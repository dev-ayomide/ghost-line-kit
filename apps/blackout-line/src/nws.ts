// Reads the NWS (api.weather.gov) active-alerts response. Pure.
// NWS text is untrusted: this file only parses and filters. Cleaning to GSM-7 happens in summary.ts.
import { z } from 'zod';

export type Severity = 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';

export interface Alert {
  id: string;
  event: string;
  severity: Severity;
  /** Raw `instruction` text. Cleaned later by `actionText`. */
  instruction?: string;
  area?: string;
  /** Epoch ms, from `ends` else `expires`. */
  expiresAt?: number;
  /** For example `Until Fri 9 PM`, built from the digits of the alert's own timestamp. */
  untilText?: string;
}

export interface Parsed {
  alerts: Alert[];
  /** Features that failed validation. */
  skipped: number;
  /** false when the response has no `features` array, or every feature failed. */
  shapeOk: boolean;
}

// Only the fields the app uses. Unknown fields are ignored.
const Props = z.object({
  id: z.string().nullish(),
  event: z.string().min(1),
  status: z.string(),
  messageType: z.string().nullish(),
  severity: z.string().nullish(),
  instruction: z.string().nullish(),
  areaDesc: z.string().nullish(),
  expires: z.string().nullish(),
  ends: z.string().nullish(),
});
const Feature = z.object({ id: z.string().nullish(), properties: Props });
const Collection = z.object({ features: z.array(z.unknown()) });

const SEVERITIES: readonly Severity[] = ['Extreme', 'Severe', 'Moderate', 'Minor'];
const RANK: Record<Severity, number> = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };

export function toSeverity(value: unknown): Severity {
  return SEVERITIES.find((s) => s === value) ?? 'Unknown';
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/**
 * `until Fri 9 PM` from a timestamp like `2026-11-20T21:00:00-06:00`. It reads the local date
 * and time written in the timestamp, so no time-zone data is needed and the time is in the
 * alert's own zone. `undefined` when the text does not match.
 */
export function formatUntil(iso: unknown): string | undefined {
  if (typeof iso !== 'string') return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (m === null) return undefined;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return undefined;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return undefined;
  const weekday = DAYS[date.getUTCDay()];
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const minutes = mi === 0 ? '' : `:${String(mi).padStart(2, '0')}`;
  return `Until ${weekday} ${hour12}${minutes} ${h < 12 ? 'AM' : 'PM'}`;
}

/**
 * Reads a response. `Test`, `Exercise` and `Draft` alerts (status not `Actual`) and `Cancel`
 * messages are dropped. A feature that fails validation is skipped and counted.
 * (The design shows a `now` argument. It is not needed here: expiry is checked by `activeAlerts`.)
 */
export function parseAlerts(raw: unknown): Parsed {
  const collection = Collection.safeParse(raw);
  if (!collection.success) return { alerts: [], skipped: 0, shapeOk: false };
  const features = collection.data.features;
  const alerts: Alert[] = [];
  let skipped = 0;
  features.forEach((item, index) => {
    const f = Feature.safeParse(item);
    if (!f.success) {
      skipped += 1;
      return;
    }
    const p = f.data.properties;
    if (p.status !== 'Actual' || p.messageType === 'Cancel') return;
    const endIso = p.ends ?? p.expires ?? undefined;
    const expiresAt = endIso === undefined ? Number.NaN : Date.parse(endIso);
    const alert: Alert = {
      id: p.id ?? f.data.id ?? `feature-${index}`,
      event: p.event,
      severity: toSeverity(p.severity),
    };
    if (p.instruction) alert.instruction = p.instruction;
    if (p.areaDesc) alert.area = p.areaDesc;
    if (Number.isFinite(expiresAt)) alert.expiresAt = expiresAt;
    const until = formatUntil(endIso);
    if (until !== undefined) alert.untilText = until;
    alerts.push(alert);
  });
  const shapeOk = features.length === 0 || skipped < features.length;
  return { alerts, skipped, shapeOk };
}

/**
 * Alerts that have not expired, most severe first, then earliest end, then id. An alert with
 * no end time is kept: hiding a possible danger is worse than showing it.
 */
export function activeAlerts(alerts: readonly Alert[], now: number, max: number): Alert[] {
  return alerts
    .filter((a) => a.expiresAt === undefined || a.expiresAt > now)
    .sort((a, b) => {
      const bySeverity = RANK[a.severity] - RANK[b.severity];
      if (bySeverity !== 0) return bySeverity;
      const ea = a.expiresAt ?? Number.POSITIVE_INFINITY;
      const eb = b.expiresAt ?? Number.POSITIVE_INFINITY;
      if (ea !== eb) return ea < eb ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    })
    .slice(0, max);
}
