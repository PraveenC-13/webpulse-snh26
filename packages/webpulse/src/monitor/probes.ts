export type FetchLike = typeof fetch;

export interface PingProbeResult {
  ok: boolean;
  rttMs: number;
  ts: number;
  timedOut: boolean;
}

export interface ThroughputProbeResult {
  ok: boolean;
  throughputKbps: number;
  bytes: number;
  durationMs: number;
  ts: number;
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export async function runPingProbe(
  url: string,
  options?: {
    fetchFn?: FetchLike;
    timeoutMs?: number;
    headers?: Record<string, string>;
  },
): Promise<PingProbeResult> {
  const fetchFn = options?.fetchFn ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 2500;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  const t0 = nowMs();
  try {
    const res = await fetchFn(url, {
      method: 'GET',
      cache: 'no-store',
      headers: options?.headers,
      signal: controller?.signal,
    });
    const rttMs = Math.max(1, Math.round(nowMs() - t0));
    return {
      ok: res.ok,
      rttMs,
      ts: Date.now(),
      timedOut: false,
    };
  } catch (err) {
    const rttMs = Math.max(1, Math.round(nowMs() - t0));
    const timedOut = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      rttMs,
      ts: Date.now(),
      timedOut,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function runThroughputProbe(
  url: string,
  options?: {
    fetchFn?: FetchLike;
    timeoutMs?: number;
    headers?: Record<string, string>;
  },
): Promise<ThroughputProbeResult> {
  const fetchFn = options?.fetchFn ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 4500;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  const t0 = nowMs();
  try {
    const res = await fetchFn(url, {
      method: 'GET',
      cache: 'no-store',
      headers: options?.headers,
      signal: controller?.signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        throughputKbps: 0,
        bytes: 0,
        durationMs: Math.max(1, Math.round(nowMs() - t0)),
        ts: Date.now(),
      };
    }
    const buf = await res.arrayBuffer();
    const durationMs = Math.max(1, nowMs() - t0);
    const bytes = buf.byteLength;
    const throughputKbps = Math.round((bytes * 8) / durationMs);
    return {
      ok: true,
      throughputKbps,
      bytes,
      durationMs: Math.round(durationMs),
      ts: Date.now(),
    };
  } catch {
    return {
      ok: false,
      throughputKbps: 0,
      bytes: 0,
      durationMs: Math.max(1, Math.round(nowMs() - t0)),
      ts: Date.now(),
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
