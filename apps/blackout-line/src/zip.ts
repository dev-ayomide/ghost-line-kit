// ZIP parsing and the default ZIP-to-point lookup (a table in the config). Pure.
import { blackoutConfig } from './app.config.ts';

export interface GeoPoint {
  lat: number;
  lon: number;
}

/** Looks up the point (and state label) of a 5-digit ZIP. `undefined` when the ZIP is not covered. */
export type LocateZip = (zip: string) => (GeoPoint & { state: string }) | undefined;

const ZIP_RE = /^(\d{5})(?:-\d{4})?$/;

/** A 5-digit US ZIP, or a ZIP+4 (cut to 5 digits). Anything else gives `undefined`. */
export function parseZip(s: unknown): string | undefined {
  if (typeof s !== 'string') return undefined;
  const m = ZIP_RE.exec(s.trim());
  return m?.[1];
}

/**
 * Default `locateZip`: a lookup in `blackoutConfig.demoZips`. This is demo coverage,
 * not the whole of the US. Inject another `locateZip` for full coverage.
 */
export const locateZipFromTable: LocateZip = (zip) => {
  if (!Object.hasOwn(blackoutConfig.demoZips, zip)) return undefined;
  const row = blackoutConfig.demoZips[zip];
  return row === undefined ? undefined : { lat: row.lat, lon: row.lon, state: row.state };
};
