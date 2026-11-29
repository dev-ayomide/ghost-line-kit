// Store key builders and record types. All keys start with "bl:". Records are JSON with `v: 1`.
// Keys are built only from the kit-provided phone, a normalised number, a ZIP or a config id,
// never from message text. The kit's own keys (user:, pending:, session:, ratelimit:) are not touched.
import type { Alert } from './nws.ts';

export const keys = {
  seen: (phone: string): string => `bl:seen:${phone}`,
  zip: (phone: string): string => `bl:zip:${phone}`,
  sim: (phone: string): string => `bl:sim:${phone}`,
  flow: (phone: string): string => `bl:flow:${phone}`,
  fam: (owner: string): string => `bl:fam:${owner}`,
  rev: (member: string): string => `bl:rev:${member}`,
  block: (member: string): string => `bl:block:${member}`,
  rcpt: (member: string): string => `bl:rcpt:${member}`,
  cnt: (owner: string): string => `bl:cnt:${owner}`,
  ci: (owner: string): string => `bl:ci:${owner}`,
  cache: (zip: string): string => `bl:cache:${zip}`,
} as const;

export interface SeenRecord {
  v: 1;
}

/** The Person's last ZIP and the page cursor for NEXT. */
export interface ZipRecord {
  v: 1;
  zip: string;
  at: number;
  offset: number;
}

export interface SimRecord {
  v: 1;
  /** Epoch ms when Simulation ends. */
  until: number;
}

export type FlowName = 'alerts' | 'shelter' | 'ok' | 'help' | 'family';

export interface FlowRecord {
  v: 1;
  flow: FlowName;
  path: string[];
  data: Record<string, string>;
  /** Expiry, epoch ms. */
  exp: number;
}

export type MemberStatus = 'pending' | 'confirmed' | 'declined' | 'removed';

export interface Member {
  /** E.164. */
  phone: string;
  label: string;
  status: MemberStatus;
  invitedAt: number;
}

export interface FamilyList {
  v: 1;
  /** How the Person is named in messages to family (FAMILY NAME). */
  selfLabel?: string;
  /** At most 5. */
  members: Member[];
  /** phone -> time of the last Invitation. Pruned after 7 days. */
  invited: Record<string, number>;
}

/** Owners (Persons) whose list holds this member number. At most 20. */
export interface RevRecord {
  v: 1;
  owners: string[];
}

export interface BlockRecord {
  v: 1;
  at: number;
}

/** Invitation times to one recipient in the last 24 hours. */
export interface RcptRecord {
  v: 1;
  inv: number[];
}

/** Send times of one Person, pruned by window. */
export interface CountRecord {
  v: 1;
  ok: number[];
  help: number[];
  inv: number[];
}

export interface CheckInRecord {
  v: 1;
  id: string;
  kind: 'ok' | 'help';
  at: number;
  recipients: { phone: string; status: 'queued' | 'sent' | 'failed'; attempts: number; reason?: 'limited' }[];
}

export interface CacheRecord {
  v: 1;
  at: number;
  alerts: Alert[];
}
