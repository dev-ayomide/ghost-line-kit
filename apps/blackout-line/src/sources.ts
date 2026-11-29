// Where alerts come from: the Simulation storm, the Demo_Mode fixture, or the injected
// `fetchAlerts` (with a cache). Tests and demos never reach a network: `fetchAlerts` is a function
// that the host supplies.
import type { Clock, Store } from '@ghostline/kit';
import type { BlackoutConfig, SourceKind } from './app.config.ts';
import { demoFeed, stormFeed } from './feeds.ts';
import { keys, type CacheRecord } from './keys.ts';
import { activeAlerts, parseAlerts, type Alert } from './nws.ts';
import type { LocateZip } from './zip.ts';

/**
 * Fetches the NWS active-alerts JSON for a point. The caller owns the timeout (`timeoutMs`).
 * It receives only the point (2 decimals) and the generic User-Agent: no number, no ZIP.
 */
export type FetchAlerts = (
  point: { lat: number; lon: number },
  opts: { userAgent: string; timeoutMs: number },
) => Promise<unknown>;

export interface SourcesDeps {
  store: Store;
  clock: Clock;
  fetchAlerts?: FetchAlerts;
  locateZip: LocateZip;
  demo: boolean;
  config: BlackoutConfig;
}

export type AlertsResult =
  | { kind: 'alerts'; alerts: Alert[]; source: SourceKind; ageMs?: number }
  | { kind: 'none'; source: SourceKind; ageMs?: number }
  | { kind: 'unknown_zip' }
  | { kind: 'unavailable' };

const round2 = (n: number): number => Math.round(n * 100) / 100;

function fromList(all: readonly Alert[], source: SourceKind, now: number, max: number, ageMs?: number): AlertsResult {
  const alerts = activeAlerts(all, now, max);
  const age = ageMs === undefined ? {} : { ageMs };
  return alerts.length === 0 ? { kind: 'none', source, ...age } : { kind: 'alerts', alerts, source, ...age };
}

/**
 * The active alerts for a ZIP.
 * 1. Simulation: the fictional storm. No lookup, no cache, no network.
 * 2. Demo_Mode: the demo feed for ZIPs in the table. No network.
 * 3. Live: a fresh cache, else `fetchAlerts`. A failure (a rejection, a response that is not the
 *    expected shape, or no `fetchAlerts`) is never "no alerts": it shows a cache at most 15 minutes
 *    old, with its age, or says alerts could not be checked.
 */
export async function getAlerts(deps: SourcesDeps, zip: string, sim: boolean): Promise<AlertsResult> {
  const { config } = deps;
  const now = deps.clock.now();
  const max = config.limits.maxAlerts;

  if (sim) return fromList(parseAlerts(stormFeed(now)).alerts, 'simulation', now, max);

  const point = deps.locateZip(zip);
  if (point === undefined) return { kind: 'unknown_zip' };

  if (deps.demo) return fromList(parseAlerts(demoFeed(zip, now)).alerts, 'demo', now, max);

  const cache = await deps.store.read<CacheRecord>(keys.cache(zip));
  const hasCache = cache?.v === 1 && Array.isArray(cache.alerts) && typeof cache.at === 'number';
  if (hasCache && now - cache.at < config.limits.cacheMs) return fromList(cache.alerts, 'live', now, max);

  try {
    if (deps.fetchAlerts === undefined) throw new Error('no fetchAlerts');
    const raw = await deps.fetchAlerts(
      { lat: round2(point.lat), lon: round2(point.lon) },
      { userAgent: config.userAgent, timeoutMs: config.limits.fetchTimeoutMs },
    );
    const parsed = parseAlerts(raw);
    if (!parsed.shapeOk) throw new Error('unexpected response shape');
    const fresh = activeAlerts(parsed.alerts, now, max);
    try {
      await deps.store.write<CacheRecord>(keys.cache(zip), { v: 1, at: now, alerts: fresh });
    } catch {
      // A cache that cannot be written must not hide an alert.
    }
    return fromList(fresh, 'live', now, max);
  } catch {
    if (hasCache && now - cache.at <= config.limits.staleMaxMs) {
      return fromList(cache.alerts, 'live', now, max, now - cache.at);
    }
    return { kind: 'unavailable' };
  }
}
