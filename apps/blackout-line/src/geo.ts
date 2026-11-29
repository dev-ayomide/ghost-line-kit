// Distance and nearest shelter. Pure.

export interface Shelter {
  id: string;
  name: string;
  address: string;
  lat: number;
  lon: number;
  /** A note about capacity. Fictional in the demo list. */
  capacity: string;
}

const EARTH_RADIUS_MILES = 3958.8;

/** Great-circle (haversine) distance in miles. */
export function distanceMiles(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The shelter with the smallest distance from `origin`. A tie goes to the lower id, so the
 * result is stable. A shelter with a non-finite coordinate is skipped. `undefined` when none.
 */
export function nearestShelter(
  origin: { lat: number; lon: number },
  shelters: readonly Shelter[],
): Shelter | undefined {
  let best: Shelter | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const s of shelters) {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue;
    const d = distanceMiles(origin, s);
    if (d < bestDistance || (d === bestDistance && best !== undefined && s.id < best.id)) {
      best = s;
      bestDistance = d;
    }
  }
  return best;
}
