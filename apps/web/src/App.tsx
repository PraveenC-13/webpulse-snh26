import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NetworkMonitor,
  PredictionEvaluator,
  predictDegradation,
  type EvaluatorMetrics,
  type NetworkSample,
  type PolicyState,
  type Prediction,
} from '@webpulse/core';
import { Activity, Radio } from 'lucide-react';
import { AlertsFeed } from './components/AlertsFeed';
import { ChaosControls } from './components/ChaosControls';
import { IncidentForm } from './components/IncidentForm';
import {
  InspectorPanel,
  type PolicyActionLogEntry,
  type RttChartPoint,
} from './components/InspectorPanel';
import { MediaFeed } from './components/MediaFeed';
import { MetricsBar } from './components/MetricsBar';
import { TransitMap } from './components/TransitMap';
import { BaselineApiClient } from './lib/baseline-client';
import type {
  AlertSeverity,
  ClientMetrics,
  CorridorAnalytics,
  IncidentReport,
  TransitAlert,
  TransitRoute,
  Vehicle,
} from './lib/types';

function inferPolicyState(sample: NetworkSample, pred: Prediction): PolicyState {
  if (!sample.online || sample.lossRate >= 0.8) return 'OFFLINE';
  if (sample.rttMs >= 420 || sample.lossRate >= 0.15 || pred.pDegradation15s >= 0.85) {
    return 'DEGRADED';
  }
  if (pred.pDegradation15s >= 0.55) return 'WARNING';
  return 'GOOD';
}

export function App() {
  const chaosSessionId = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('chaosSession') ?? 'ops-default';
  }, []);

  const clientRef = useRef(new BaselineApiClient(chaosSessionId));
  const monitorRef = useRef<NetworkMonitor | null>(null);
  const evaluatorRef = useRef(new PredictionEvaluator(15));

  const [routes, setRoutes] = useState<TransitRoute[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [alerts, setAlerts] = useState<TransitAlert[]>([]);
  const [analytics, setAnalytics] = useState<CorridorAnalytics | null>(null);
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState('all');
  const [frameSvg, setFrameSvg] = useState<string | null>(null);
  const [frameBytes, setFrameBytes] = useState(0);

  const [monitorSample, setMonitorSample] = useState<NetworkSample | null>(null);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [policyState, setPolicyState] = useState<PolicyState>('GOOD');
  const [evaluatorMetrics, setEvaluatorMetrics] = useState<EvaluatorMetrics | null>(null);
  const [rttHistory, setRttHistory] = useState<RttChartPoint[]>([]);
  const [actionLog, setActionLog] = useState<PolicyActionLogEntry[]>([]);

  const [metrics, setMetrics] = useState<ClientMetrics>({
    totalRequests: 0,
    failedRequests: 0,
    bytesTransferred: 0,
    lostActions: 0,
    queuedActions: 0,
    lastRttMs: null,
  });
  const [onlineStatus, setOnlineStatus] = useState<'connected' | 'error'>('connected');

  const syncMetrics = useCallback(() => {
    setMetrics(clientRef.current.getMetrics());
  }, []);

  useEffect(() => {
    const monitor = new NetworkMonitor({
      sampleIntervalMs: 1000,
      pingEveryTicks: 2,
      throughputEveryTicks: 6,
      getHeaders: () => ({ 'X-Chaos-Session': chaosSessionId }),
    });
    monitorRef.current = monitor;
    let prevState: PolicyState = 'GOOD';

    const unsub = monitor.onSample((sample) => {
      const samples = monitor.getSamples();
      const pred = predictDegradation(samples);
      evaluatorRef.current.record(sample, pred);
      const nextState = inferPolicyState(sample, pred);

      setMonitorSample(sample);
      setPrediction(pred);
      setPolicyState(nextState);
      setEvaluatorMetrics(evaluatorRef.current.getMetrics());
      setRttHistory((prev) => [
        ...prev.slice(-29),
        {
          ts: sample.ts,
          actualRttMs: sample.rttMs,
          expectedRttMs: pred.expectedRttMs,
          pDegradation15s: pred.pDegradation15s,
        },
      ]);

      if (nextState !== prevState) {
        prevState = nextState;
        setActionLog((prev) => [
          {
            id: `${sample.ts}-${nextState}`,
            ts: sample.ts,
            state: nextState,
            message: pred.reasons[0] ?? `State -> ${nextState}`,
          },
          ...prev.slice(0, 29),
        ]);
      }
    });

    monitor.start();
    return () => {
      unsub();
      monitor.stop();
      monitorRef.current = null;
    };
  }, [chaosSessionId]);

  const refreshData = useCallback(async () => {
    const client = clientRef.current;
    try {
      const [vehRes, alRes, anRes] = await Promise.all([
        client.fetchVehicles(),
        client.fetchAlerts(),
        client.fetchAnalytics(),
      ]);
      setVehicles(vehRes.vehicles);
      setAlerts(alRes.alerts);
      setAnalytics(anRes);
      setOnlineStatus('connected');
    } catch {
      setOnlineStatus('error');
    } finally {
      syncMetrics();
    }
  }, [syncMetrics]);

  const refreshCamera = useCallback(async () => {
    const targetRoute = selectedRouteId === 'all' ? 'blue-express' : selectedRouteId;
    try {
      const frame = await clientRef.current.fetchCameraFrame(targetRoute);
      setFrameSvg(frame.svg);
      setFrameBytes(frame.bytes);
    } catch {
      // Baseline app does not adapt or fall back on media errors
    } finally {
      syncMetrics();
    }
  }, [selectedRouteId, syncMetrics]);

  useEffect(() => {
    const client = clientRef.current;
    Promise.all([client.fetchRoutes(), client.fetchIncidents()])
      .then(([loadedRoutes, loadedIncidents]) => {
        setRoutes(loadedRoutes);
        setIncidents(loadedIncidents);
      })
      .catch(() => {
        setOnlineStatus('error');
      })
      .finally(syncMetrics);

    void refreshData();
  }, [refreshData, syncMetrics]);

  useEffect(() => {
    const pollTimer = setInterval(() => {
      void refreshData();
    }, 1500);
    return () => clearInterval(pollTimer);
  }, [refreshData]);

  useEffect(() => {
    void refreshCamera();
    const camTimer = setInterval(() => {
      void refreshCamera();
    }, 4000);
    return () => clearInterval(camTimer);
  }, [refreshCamera]);

  const handleIncidentSubmit = async (input: {
    title: string;
    routeId: string;
    severity: AlertSeverity;
    description: string;
  }) => {
    try {
      const created = await clientRef.current.submitIncident(input);
      setIncidents((prev) => [created, ...prev]);
      void refreshData();
    } finally {
      syncMetrics();
    }
  };

  return (
    <div className="min-h-screen bg-[#060a13] text-slate-100">
      <header className="border-b border-slate-800/90 bg-slate-950/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 ring-1 ring-sky-500/40">
              <Activity className="h-5 w-5 text-sky-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-white">LiveRoute Ops</h1>
                <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-300">
                  Day 3 · Predictor + Inspector
                </span>
              </div>
              <p className="text-xs text-slate-400">WebPulse Transit Command Center</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                onlineStatus === 'connected'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              {onlineStatus === 'connected' ? 'API Connected' : 'API Degraded'}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-4">
        <MetricsBar metrics={metrics} modeLabel="MONITORING" />

        <ChaosControls sessionId={chaosSessionId} />

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-5">
            <div data-testid="transit-map">
              <TransitMap
                routes={routes}
                vehicles={vehicles}
                selectedRouteId={selectedRouteId}
                onSelectRoute={setSelectedRouteId}
              />
            </div>
            <MediaFeed
              routeId={selectedRouteId}
              frameSvg={frameSvg}
              frameBytes={frameBytes}
              qualityLabel="high (fixed)"
            />
          </div>

          <div className="space-y-4 xl:col-span-3">
            <AlertsFeed alerts={alerts} analytics={analytics} selectedRouteId={selectedRouteId} />
            <IncidentForm routes={routes} incidents={incidents} onSubmit={handleIncidentSubmit} />
          </div>

          <div className="xl:col-span-4">
            <InspectorPanel
              sample={monitorSample}
              prediction={prediction}
              policyState={policyState}
              evaluator={evaluatorMetrics}
              history={rttHistory}
              actionLog={actionLog}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
