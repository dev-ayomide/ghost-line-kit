// The message router and the FAMILY command parser. Pure and rule-based: the words that send a
// message to family must not depend on a model's reading.
import { blackoutConfig } from './app.config.ts';

const ZIP_ONLY = /^\d{5}(-\d{4})?$/;

/** Upper-case, straight apostrophes, one space between words, no trailing . ! or ?. */
function normalise(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '')
    .trim();
}

const W = blackoutConfig.words;
const has = (list: readonly string[], s: string): boolean => list.includes(s);

/**
 * Chooses the intent for a message. The first match wins:
 * a ZIP, ALERTS/ALERT/WEATHER, NEXT, SHELTER, OK, HELP, FAMILY, SIMULATE or EXIT, YES, NO, MENU,
 * a menu digit, otherwise `freetext`. `OK` and `HELP` match the whole message only, so
 * `ok thanks` sends nothing. Never returns `unrecognized`.
 */
export function routeIntent(text: string): string {
  const t = normalise(typeof text === 'string' ? text : '');
  const first = t.split(' ')[0] ?? '';
  if (ZIP_ONLY.test(t)) return 'alerts';
  if (has(W.alerts, first)) return 'alerts';
  if (has(W.next, t)) return 'next';
  if (has(W.shelter, first)) return 'shelter';
  if (has(W.ok, t)) return 'checkin_ok';
  if (has(W.help, t)) return 'checkin_help';
  if (has(W.family, first)) return 'family';
  if (has(W.simulate, first) || has(W.exit, t)) return 'simulate';
  if (has(W.yes, t)) return 'yes';
  if (has(W.no, t)) return 'no';
  if (has(W.menu, t)) return 'menu';
  if (/^(0|00|[1-5])$/.test(t)) return 'choice';
  return 'freetext';
}

export type FamilyCommand =
  | { kind: 'list' }
  | { kind: 'add'; phone: string; label: string }
  | { kind: 'remove'; n: number }
  | { kind: 'name'; label: string }
  | { kind: 'unknown' };

const PHONE_TOKEN = /^[+\d().-]+$/;

/**
 * Parses `FAMILY`, `FAMILY LIST`, `FAMILY ADD <phone> <label>`, `FAMILY REMOVE <n>` and
 * `FAMILY NAME <label>`. In `ADD`, the longest run of tokens made of `+ 0-9 ( ) . -` is the
 * phone and the rest is the label. The label keeps the case it was written in.
 */
export function parseFamily(text: string): FamilyCommand {
  const tokens = (typeof text === 'string' ? text : '').trim().split(/\s+/).filter((t) => t !== '');
  if (tokens.length === 0 || tokens[0]?.toUpperCase() !== 'FAMILY') return { kind: 'unknown' };
  const sub = tokens[1]?.toUpperCase();
  const rest = tokens.slice(2);
  switch (sub) {
    case undefined:
    case 'LIST':
      return { kind: 'list' };
    case 'ADD': {
      let i = 0;
      while (i < rest.length && PHONE_TOKEN.test(rest[i] ?? '')) i += 1;
      if (i === 0) return { kind: 'unknown' };
      return { kind: 'add', phone: rest.slice(0, i).join(' '), label: rest.slice(i).join(' ') };
    }
    case 'REMOVE': {
      const n = rest[0] !== undefined && /^\d{1,2}$/.test(rest[0]) ? Number(rest[0]) : Number.NaN;
      return Number.isInteger(n) ? { kind: 'remove', n } : { kind: 'unknown' };
    }
    case 'NAME':
      return { kind: 'name', label: rest.join(' ') };
    default:
      return { kind: 'unknown' };
  }
}
