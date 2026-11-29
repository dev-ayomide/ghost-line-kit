// Shared types and small helpers for the I/O layer (tools, flows, invitations, check-ins).
import type { ChannelAdapter, ChannelType, Clock, RateLimiter, SafeLogger, Store } from '@ghostline/kit';
import type { BlackoutConfig } from './app.config.ts';
import { expire, emptyFamily, type FamilyCfg } from './family.ts';
import type { Shelter } from './geo.ts';
import { keys, type CountRecord, type FamilyList, type RcptRecord } from './keys.ts';
import type { FetchAlerts } from './sources.ts';
import type { LocateZip } from './zip.ts';

/** Where SHELTER looks. The default is the labelled demo list. A real dataset can replace it. */
export interface ShelterSource {
  /** Tells the Person what the list is. Shown in every shelter reply. */
  label: string;
  /** A shorter label for a 140-character screen. Falls back to `label`. */
  ussdLabel?: string;
  shelters: readonly Shelter[];
}

export interface ToolDeps {
  store: Store;
  clock: Clock;
  rateLimiter: RateLimiter;
  logger: SafeLogger;
  /** For family messages. Without it those tools say family messages are unavailable and send nothing. */
  sms?: ChannelAdapter;
  /** The only network path. Without it there is no live data. */
  fetchAlerts?: FetchAlerts;
  locateZip: LocateZip;
  shelters: ShelterSource;
  /** Demo_Mode: answer ZIP requests from the demo feed and never call `fetchAlerts`. */
  demo: boolean;
  config: BlackoutConfig;
}

export interface HandlerCtx {
  phone: string;
  channel: ChannelType;
  text: string;
  /** Simulation is on for this Person. */
  sim: boolean;
  now: number;
  /**
   * A line break plus the first-use line (the line is not an emergency service, call 911), or ''.
   * `defineTool` adds it AFTER the reply, so an alert reply still leads with the action.
   */
  suffix: string;
}

/** A reply, or a reply that says whether the Simulation marker applies (SIMULATE turns it on or off). */
export type Reply = string | { text: string; marker: boolean };
export type Handler = (ctx: HandlerCtx) => Promise<Reply>;

export const familyCfg = (config: BlackoutConfig): FamilyCfg => config.limits;

function isFamilyList(v: unknown): v is FamilyList {
  if (v === null || typeof v !== 'object') return false;
  const r = v as Partial<FamilyList>;
  return r.v === 1 && Array.isArray(r.members) && r.invited !== null && typeof r.invited === 'object';
}

/** The Person's family list with expired Invitations settled. An empty list when there is none. */
export async function loadFamily(deps: ToolDeps, owner: string): Promise<FamilyList> {
  const rec = await deps.store.read<unknown>(keys.fam(owner));
  const list = isFamilyList(rec) ? rec : emptyFamily();
  return expire(list, deps.clock.now(), familyCfg(deps.config));
}

export async function saveFamily(deps: ToolDeps, owner: string, list: FamilyList): Promise<void> {
  await deps.store.write(keys.fam(owner), list);
}

/** `HH:MM UTC` for the "as of" time in a no-alerts reply. */
export function utcTime(ms: number): string {
  return `${new Date(ms).toISOString().slice(11, 16)} UTC`;
}

function times(v: unknown): number[] {
  return Array.isArray(v) ? v.filter((t): t is number => typeof t === 'number') : [];
}

/** The Person's send times (OK, HELP and Invitations). An empty record when there is none. */
export async function loadCounts(deps: ToolDeps, owner: string): Promise<CountRecord> {
  const rec = await deps.store.read<Partial<CountRecord>>(keys.cnt(owner));
  return { v: 1, ok: times(rec?.ok), help: times(rec?.help), inv: times(rec?.inv) };
}

/** Invitation times to one recipient number. */
export async function loadRecipient(deps: ToolDeps, member: string): Promise<RcptRecord> {
  const rec = await deps.store.read<Partial<RcptRecord>>(keys.rcpt(member));
  return { v: 1, inv: times(rec?.inv) };
}
