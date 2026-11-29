// AWS Lambda entry for the Phantom Handset API (Function URL, payload format 2.0).
// Deployment glue owned by Claude Code. It only adapts the Lambda event to the pure handler.
// The handler, kit and apps are Kiro's code, unchanged.
import { createHandler } from '../phantom-handset/server/handler.js';
import type { HandlerRequest } from '../phantom-handset/server/handler.js';
import { createDeps } from '../phantom-handset/server/wire.js';

interface FunctionUrlEvent {
  rawPath?: string;
  queryStringParameters?: Record<string, string | undefined>;
  headers?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
  requestContext?: { http?: { method?: string } };
}

interface FunctionUrlResult {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

const MAX_BODY_BYTES = 8 * 1024;
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

let handle: ((req: HandlerRequest) => Promise<{ status: number; headers: Record<string, string>; body: unknown }>) | undefined;

function getHandle(): NonNullable<typeof handle> {
  handle ??= createHandler(createDeps(process.env));
  return handle;
}

function parseBody(raw: string | undefined, base64: boolean | undefined): unknown {
  if (!raw) return undefined;
  const text = base64 ? Buffer.from(raw, 'base64').toString('utf8') : raw;
  try {
    return JSON.parse(text);
  } catch {
    // Africa's Talking posts application/x-www-form-urlencoded. Pass the raw text to the handler.
    return text;
  }
}

export async function handler(event: FunctionUrlEvent): Promise<FunctionUrlResult> {
  try {
    const raw = event.body ?? '';
    if (Buffer.byteLength(raw) > MAX_BODY_BYTES) {
      return {
        statusCode: 413,
        headers: JSON_HEADERS,
        body: JSON.stringify({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'That message is too long. Send a shorter one.' } }),
      };
    }
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(event.headers ?? {})) if (v !== undefined) headers[k.toLowerCase()] = v;
    const res = await getHandle()({
      method: (event.requestContext?.http?.method ?? 'GET').toUpperCase(),
      path: event.rawPath ?? '/',
      query: event.queryStringParameters ?? {},
      headers,
      body: parseBody(event.body, event.isBase64Encoded),
    });
    // A string body (the USSD `CON ...` / `END ...` text) goes out as is; anything else is JSON.
    const body = res.body === undefined ? '' : typeof res.body === 'string' ? res.body : JSON.stringify(res.body);
    return { statusCode: res.status, headers: res.headers, body };
  } catch {
    return {
      statusCode: 500,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Something went wrong. Try again.' } }),
    };
  }
}
