import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  EvaluatorMetrics,
  NetworkSample,
  PolicyDecision,
  PolicyState,
  Prediction,
} from '@webpulse/core';
import { AlertsFeed } from './AlertsFeed';
import { IncidentForm } from './IncidentForm';
import { InspectorPanel, type PolicyActionLogEntry, type RttChartPoint } from './InspectorPanel';
import { MediaFeed } from './MediaFeed';
import { MetricsBar } from './MetricsBar';
import { TransitMap } from './TransitMap';
import { BaselineApiClient } from '../lib/baseline-client';
import { WebPulseApiClient } from '../lib/webpulse-client';
import type {
  AlertSeverity,
  ClientMetrics,
  CorridorAnalytics,
  IncidentReport,
  TransitAlert,
  TransitRoute,
  Vehicle,
} from '../lib/types';

interface LiveRouteBoardProps {
  mode: 'baseline' | 'webpulse';
  chaosSessionId: string;
  compact?: boolean;
  showInspector?: boolean;
  publishBenchGlobals?: boolean;
  fastMonitor?: boolean;
}

export function LiveRouteBoard({
  mode,
  chaosSessionId,
  compact = false,
  showInspector = true,
  publishBenchGlobals = false,
  fastMonitor = false,
}: LiveRouteBoardProps) {
  const baselineRef = useRef<BaselineApiClient | null>(null);
  const webpulseRef = useRef<WebPulseApiClient | null>(null);

  const [routes, setRoutes] = useState<TransitRoute[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [alerts, setAlerts] = useState<TransitAlert[]>([]);
  const [analytics, setAnalytics] = useState<CorridorAnalytics | null>(null);
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState('all');
  const [frameSvg, setFrameSvg] = useState<string | null>(null);
  const [frameBytes, setFrameBytes] = useState(0);
  const [mediaQualityLabel, setMediaQualityLabel] = useState(
    mode === 'baseline' ? 'high (fixed)' : 'high',
  );

  const [sample, setSample] = useState<NetworkSample | null>(null);
  const [prediction, setPrediction] = useState<Prediction | null>(null);
  const [decision, setDecision] = useState<PolicyDecision | null>(null);
  const [policyState, setPolicyState] = useState<PolicyState>('GOOD');
  const [evaluator, setEvaluator] = useState<EvaluatorMetrics | null>(null);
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

  const uiStallMsRef = useRef(0);

  useEffect(() => {
    // Track main-thread responsiveness lag (>50ms frame gap) for benchmark UI-stall metric
    let lastTick = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const delta = now - lastTick;
      if (delta > 160) {
        uiStallMsRef.current += Math.round(delta - 100);
      }
      lastTick = now;
    }, 100);
    return () => clearInterval(timer);
  }, []);

  const syncMetrics = useCallback(() => {
    const next =
      mode === 'webpulse' ? webpulseRef.current?.getMetrics() : baselineRef.current?.getMetrics();
    if (next) setMetrics(next);

    if (publishBenchGlobals) {
      const w = window as unknown as { __WEBPULSE_BENCH__?: Record<string, unknown> };
      if (mode === 'webpulse' && webpulseRef.current) {
        w.__WEBPULSE_BENCH__ = {
          ...webpulseRef.current.getBenchStats(),
          uiStallMs: uiStallMsRef.current,
        };
      } else if (mode === 'baseline' && baselineRef.current) {
        w.__WEBPULSE_BENCH__ = {
          ...baselineRef.current.getBenchStats(),
          uiStallMs: uiStallMsRef.current,
          precision: null,
          recall: null,
          meanLeadTimeSec: null,
        };
      }
    }
  }, [mode, publishBenchGlobals]);

  useEffect(() => {
    if (mode === 'webpulse') {
      const client = new WebPulseApiClient(chaosSessionId, {
        sampleIntervalMs: fastMonitor ? 450 : 1000,
      });
      webpulseRef.current = client;
      baselineRef.current = null;

      const stop = client.start((snap) => {
        setSample(snap.sample);
        setPrediction(snap.prediction);
        setDecision(snap.decision);
        setPolicyState(snap.decision.state);
        setEvaluator(snap.evaluator);
        setMetrics(snap.metrics);

        if (snap.sample && snap.prediction) {
          setRttHistory((prev) => [
            ...prev.slice(-29),
            {
              ts: snap.sample!.ts,
              actualRttMs: snap.sample!.rttMs,
              expectedRttMs: snap.prediction!.expectedRttMs,
              pDegradation15s: snap.prediction!.pDegradation15s,
            },
          ]);
        }
        if (snap.actionEvent) {
          setActionLog((prev) => [
            {
              id: `${Date.now()}-${snap.actionEvent!.state}`,
              ts: Date.now(),
              state: snap.actionEvent!.state,
              message: snap.actionEvent!.message,
            },
            ...prev.slice(0, 29),
          ]);
        }
      });

      return () => {
        stop();
        webpulseRef.current = null;
      };
    }

    const base = new BaselineApiClient(chaosSessionId);
    baselineRef.current = base;
    webpulseRef.current = null;

    return () => {
      baselineRef.current = null;
    };
  }, [mode, chaosSessionId, fastMonitor]);

  const refreshData = useCallback(async () => {
    try {
      if (mode === 'webpulse' && webpulseRef.current) {
        const c = webpulseRef.current;
        const [vehRes, alRes, anRes] = await Promise.all([
          c.fetchVehicles(),
          c.fetchAlerts(),
          c.fetchAnalytics(),
        ]);
        setVehicles(vehRes.vehicles);
        setAlerts(alRes.alerts);
        setAnalytics(anRes);
      } else if (baselineRef.current) {
        const b = baselineRef.current;
        const [vehRes, alRes, anRes] = await Promise.all([
          b.fetchVehicles(),
          b.fetchAlerts(),
          b.fetchAnalytics(),
        ]);
        setVehicles(vehRes.vehicles);
        setAlerts(alRes.alerts);
        setAnalytics(anRes);
      }
    } catch {
      // Errors tracked inside client metrics
    } finally {
      syncMetrics();
    }
  }, [mode, syncMetrics]);

  const refreshCamera = useCallback(async () => {
    const targetRoute = selectedRouteId === 'all' ? 'blue-express' : selectedRouteId;
    try {
      if (mode === 'webpulse' && webpulseRef.current) {
        const frame = await webpulseRef.current.fetchCameraFrame(targetRoute);
        setFrameSvg(frame.svg);
        setFrameBytes(frame.bytes);
        setMediaQualityLabel(frame.quality);
      } else if (baselineRef.current) {
        const frame = await baselineRef.current.fetchCameraFrame(targetRoute);
        setFrameSvg(frame.svg);
        setFrameBytes(frame.bytes);
        setMediaQualityLabel('high (fixed)');
      }
    } catch {
      // Errors tracked inside client metrics
    } finally {
      syncMetrics();
    }
  }, [mode, selectedRouteId, syncMetrics]);

  useEffect(() => {
    const loadInit = async () => {
      try {
        if (mode === 'webpulse' && webpulseRef.current) {
          const [r, inc] = await Promise.all([
            webpulseRef.current.fetchRoutes(),
            webpulseRef.current.fetchIncidents(),
          ]);
          setRoutes(r);
          setIncidents(inc);
        } else if (baselineRef.current) {
          const [r, inc] = await Promise.all([
            baselineRef.current.fetchRoutes(),
            baselineRef.current.fetchIncidents(),
          ]);
          setRoutes(r);
          setIncidents(inc);
        }
      } catch {
        // Ignored
      } finally {
        syncMetrics();
      }
    };
    void loadInit();
    void refreshData();
  }, [mode, refreshData, syncMetrics]);

  // Adaptive sync interval when WebPulse is ON; fixed 1500ms polling in baseline mode
  const syncIntervalMs =
    mode === 'webpulse' ? Math.max(1000, decision?.syncIntervalMs || 4000) : 1500;

  useEffect(() => {
    const timer = setInterval(() => {
      void refreshData();
    }, syncIntervalMs);
    return () => clearInterval(timer);
  }, [refreshData, syncIntervalMs]);

  useEffect(() => {
    void refreshCamera();
    const camInterval = mode === 'webpulse' && decision?.state === 'DEGRADED' ? 6000 : 4000;
    const camTimer = setInterval(() => {
      void refreshCamera();
    }, camInterval);
    return () => clearInterval(camTimer);
  }, [mode, decision?.state, refreshCamera]);

  const handleIncidentSubmit = async (input: {
    title: string;
    routeId: string;
    severity: AlertSeverity;
    description: string;
  }): Promise<{ queued?: boolean }> => {
    try {
      if (mode === 'webpulse' && webpulseRef.current) {
        const res = await webpulseRef.current.submitIncident(input);
        setIncidents((prev) => [res.incident, ...prev]);
        void refreshData();
        return { queued: res.queued };
      }
      if (baselineRef.current) {
        const created = await baselineRef.current.submitIncident(input);
        setIncidents((prev) => [created, ...prev]);
        void refreshData();
      }
      return { queued: false };
    } finally {
      syncMetrics();
    }
  };

  return (
    <div className="space-y-4">
      <MetricsBar
        metrics={metrics}
        modeLabel={mode === 'webpulse' ? `WEBPULSE (${policyState})` : 'BASELINE (OFF)'}
      />

      {compact ? (
        <div className="space-y-3">
          <div data-testid="transit-map">
            <TransitMap
              routes={routes}
              vehicles={vehicles}
              selectedRouteId={selectedRouteId}
              onSelectRoute={setSelectedRouteId}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <MediaFeed
              routeId={selectedRouteId}
              frameSvg={frameSvg}
              frameBytes={frameBytes}
              qualityLabel={mediaQualityLabel}
            />
            <IncidentForm
              routes={routes}
              incidents={incidents}
              queuedCount={metrics.queuedActions}
              onSubmit={handleIncidentSubmit}
            />
          </div>
          <AlertsFeed alerts={alerts} analytics={analytics} selectedRouteId={selectedRouteId} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className={showInspector ? 'space-y-4 xl:col-span-5' : 'space-y-4 xl:col-span-8'}>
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
              qualityLabel={mediaQualityLabel}
            />
          </div>

          <div className={showInspector ? 'space-y-4 xl:col-span-3' : 'space-y-4 xl:col-span-4'}>
            <AlertsFeed alerts={alerts} analytics={analytics} selectedRouteId={selectedRouteId} />
            <IncidentForm
              routes={routes}
              incidents={incidents}
              queuedCount={metrics.queuedActions}
              onSubmit={handleIncidentSubmit}
            />
          </div>

          {showInspector && (
            <div className="xl:col-span-4">
              <InspectorPanel
                sample={sample}
                prediction={prediction}
                decision={decision}
                policyState={policyState}
                evaluator={evaluator}
                history={rttHistory}
                actionLog={actionLog}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
