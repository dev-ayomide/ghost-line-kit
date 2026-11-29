// The Person's saved ZIP (bl:zip:<phone>): the only location data the app keeps.
import type { ToolDeps } from './context.ts';
import { keys, type ZipRecord } from './keys.ts';

export async function loadZipRecord(deps: ToolDeps, phone: string): Promise<ZipRecord | undefined> {
  const rec = await deps.store.read<ZipRecord>(keys.zip(phone));
  return rec?.v === 1 && typeof rec.zip === 'string' && /^\d{5}$/.test(rec.zip) ? rec : undefined;
}

export async function saveZipRecord(deps: ToolDeps, phone: string, zip: string, offset: number): Promise<void> {
  await deps.store.write<ZipRecord>(keys.zip(phone), { v: 1, zip, at: deps.clock.now(), offset });
}
