// Fictional NWS-shaped data for Demo_Mode and Simulation, built from the clock so `expires` is
// always in the future and a demo never goes stale. The text is invented: it copies no real
// alert for a real place. Pure.
import { blackoutConfig } from './app.config.ts';

const ZONE_OFFSET_MIN = -6 * 60;
const ZONE_SUFFIX = '-06:00';

/** An ISO time written in a fixed zone (UTC-6), as NWS writes it: `2026-11-20T21:00:00-06:00`. */
function localIso(ms: number): string {
  return new Date(ms + ZONE_OFFSET_MIN * 60_000).toISOString().slice(0, 19) + ZONE_SUFFIX;
}

interface FeedAlert {
  id: string;
  event: string;
  severity: string;
  instruction: string | null;
  area: string;
  hours: number;
}

function feature(a: FeedAlert, now: number): unknown {
  return {
    id: `demo/${a.id}`,
    type: 'Feature',
    geometry: null,
    properties: {
      id: `demo/${a.id}`,
      areaDesc: a.area,
      status: 'Actual',
      messageType: 'Alert',
      severity: a.severity,
      event: a.event,
      sent: localIso(now),
      expires: localIso(now + a.hours * 3_600_000),
      ends: null,
      instruction: a.instruction,
      senderName: 'DEMO data',
    },
  };
}

function collection(alerts: readonly FeedAlert[], now: number): { type: 'FeatureCollection'; features: unknown[] } {
  return { type: 'FeatureCollection', features: alerts.map((a) => feature(a, now)) };
}

const DEMO_ALERTS: readonly FeedAlert[] = [
  {
    id: 'flood-1',
    event: 'Flash Flood Warning',
    severity: 'Severe',
    instruction: 'Move to higher ground now. Do not drive through flooded roads.',
    area: 'Demo County; Example County',
    hours: 3,
  },
  {
    id: 'heat-1',
    event: 'Heat Advisory',
    severity: 'Minor',
    instruction: null,
    area: 'Demo County',
    hours: 6,
  },
];

const STORM_ALERTS: readonly FeedAlert[] = [
  {
    id: 'storm-1',
    event: 'Severe Thunderstorm Warning',
    severity: 'Extreme',
    instruction: 'Take shelter now in a sturdy building. Stay away from windows. Do not go outside until it passes.',
    area: 'Practice County; Sample County',
    hours: 2,
  },
  {
    id: 'storm-2',
    event: 'Flood Watch',
    severity: 'Moderate',
    instruction: null,
    area: 'Practice County',
    hours: 5,
  },
];

/** Demo alerts for the demo ZIP that has them (77002). Any other ZIP has none. */
export function demoFeed(zip: string, now: number): { type: 'FeatureCollection'; features: unknown[] } {
  return collection(zip === blackoutConfig.demo.alertsZip ? DEMO_ALERTS : [], now);
}

/** The fictional storm served in Simulation. */
export function stormFeed(now: number): { type: 'FeatureCollection'; features: unknown[] } {
  return collection(STORM_ALERTS, now);
}
