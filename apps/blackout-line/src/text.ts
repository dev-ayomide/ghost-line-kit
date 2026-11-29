// Text cleaning for untrusted text (NWS alert text, labels): GSM-7 only, no links, one line.
// Pure. Nothing here throws.

/** Characters kept by `toGsm7`. A subset of the kit's GSM-7 set, so `detectEncoding` says GSM-7. */
const KEEP = /^[A-Za-z0-9 !"#%&'()*+,\-./:;<=>?@$_]$/;

const URL_RE = /https?:\/\/\S*|www\.\S*/gi;

function mapPunctuation(s: string): string {
  return s
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ');
}

/** Collapses every run of whitespace to one space and trims. */
export function collapse(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Makes any value safe to put in an SMS: curly quotes and dashes become plain ones,
 * accents are dropped, every other character that is not in the whitelist (emoji,
 * control and zero-width characters, right-to-left marks, `[ ] { } \ ^ ~ |`, backtick)
 * becomes a space, links are removed, and whitespace is collapsed.
 * Not a string gives ''. Idempotent.
 */
export function toGsm7(value: unknown): string {
  if (typeof value !== 'string') return '';
  const decomposed = mapPunctuation(value).normalize('NFD').replace(/\p{M}/gu, '');
  let mapped = '';
  for (const ch of decomposed) mapped += KEEP.test(ch) ? ch : ' ';
  return collapse(mapped.replace(URL_RE, ' '));
}

/**
 * Cuts `s` to at most `max` characters at a word boundary. When there is no
 * usable boundary it cuts at `max`. Never leaves half of a surrogate pair.
 */
export function cutAtWord(s: string, max: number): string {
  if (max <= 0) return '';
  if (s.length <= max) return s;
  const idx = s.lastIndexOf(' ', max);
  let out = idx > 0 ? s.slice(0, idx) : s.slice(0, max);
  const last = out.charCodeAt(out.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) out = out.slice(0, -1);
  return out;
}
