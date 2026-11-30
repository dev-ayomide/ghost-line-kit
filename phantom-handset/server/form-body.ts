/**
 * Body parsing for the Africa's Talking hooks. AT posts application/x-www-form-urlencoded;
 * curl and tests may send JSON. Pure: no node:* imports.
 */
export function parseFormBody(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  // Last value wins when a key repeats.
  for (const [k, v] of new URLSearchParams(raw)) out[k] = v;
  return out;
}
/**
 * Turns a request body into the object an adapter's zod schema can check.
 * A string starting with `{` is JSON text; any other string is a form body; anything else
 * passes through and the schema rejects it.
 */
export function normaliseBody(body: unknown): unknown {
  if (typeof body !== 'string') return body;
  const text = body.trim();
  if (text.startsWith('{')) {
    try {
      return JSON.parse(text);
    } catch {
      return undefined;
    }
  }
  return parseFormBody(body);
}
