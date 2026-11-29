import { describe, expect, it } from 'vitest';
import { blackoutConfig } from '../src/app.config.ts';
import { locateZipFromTable, parseZip } from '../src/zip.ts';

describe('demo ZIP table', () => {
  const entries = Object.entries(blackoutConfig.demoZips);

  it('holds the 33 verified ZIPs', () => {
    expect(entries).toHaveLength(33);
  });

  it.each(entries)('%s is a valid ZIP with a point inside the US and a source', (zip, row) => {
    expect(zip).toMatch(/^\d{5}$/);
    expect(row.lat).toBeGreaterThanOrEqual(17);
    expect(row.lat).toBeLessThanOrEqual(72);
    expect(row.lon).toBeGreaterThanOrEqual(-180);
    expect(row.lon).toBeLessThanOrEqual(-65);
    expect(row.state).toMatch(/^[A-Z]{2}$/);
    expect(row.source.length).toBeGreaterThan(0);
    expect(Math.round(row.lat * 100) / 100).toBe(row.lat);
    expect(Math.round(row.lon * 100) / 100).toBe(row.lon);
  });

  it('includes the demo-feed ZIPs and the three shelter-area ZIPs', () => {
    for (const zip of ['77002', '80202', '33130', '70112']) {
      expect(blackoutConfig.demoZips[zip], zip).toBeDefined();
    }
    expect(blackoutConfig.demo.alertsZip).toBe('77002');
    expect(blackoutConfig.demo.noAlertsZip).toBe('80202');
  });

  it('keeps the Simulation point equal to the 77002 point', () => {
    const houston = blackoutConfig.demoZips['77002'];
    expect(blackoutConfig.simulationPoint).toEqual({ lat: houston?.lat, lon: houston?.lon });
  });

  it('records the Census gazetteer as the source of every row', () => {
    for (const [, row] of entries) expect(row.source).toBe('US Census 2024 Gazetteer ZCTA (INTPTLAT/INTPTLONG)');
  });

  it('the default locateZip finds table ZIPs and nothing else', () => {
    expect(locateZipFromTable('77002')).toEqual({ lat: 29.76, lon: -95.37, state: 'TX' });
    expect(locateZipFromTable('99999')).toBeUndefined();
    expect(locateZipFromTable('constructor')).toBeUndefined();
    expect(parseZip('77002-1234')).toBe('77002');
  });
});
