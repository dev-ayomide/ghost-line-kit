import { ProductionLogger, SmsAdapter, UssdAdapter, MemoryStore, TestClock } from '@ghostline/kit';
import type { InboundMessage, OutboundMessage, SafeLogger } from '@ghostline/kit';
import { createHandler } from '../../server/handler.ts';
import type { HandlerApp, HandlerRequest, HandlerResponse } from '../../server/handler.ts';
import type { HookDeps } from '../../server/hooks.ts';
import { createDeps } from '../../server/wire.ts';
import './no-network.ts';

export const SECRET = 'test-secret-value';
export const SANDBOX_URL = 'https://api.sandbox.africastalking.com/version1/messaging';
export const ENV = { AT_USERNAME: 'sandbox', AT_API_KEY: 'test-api-key', WEBHOOK_SECRET: SECRET } as const;

export interface FetchCall {
  url: string;
  body: URLSearchParams;
}
/** A fake fetch that records calls and answers like the AT sandbox does. */
export function fakeFetch(): { fetch: typeof fetch; calls: FetchCall[] } {
  const calls: FetchCall[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: new URLSearchParams(String(init?.body ?? '')) });
    return new Response(
      JSON.stringify({ SMSMessageData: { Recipients: [{ statusCode: 101, status: 'Success', messageId: `ATXid_${calls.length}` }] } }),
      { status: 201, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;
  return { fetch: f, calls };
}

export function form(record: Record<string, string>): string {
  return new URLSearchParams(record).toString();
}
export const smsForm = (from: string, text: string): string =>
  form({ from, to: '12345', text, date: '2026-11-29 10:00:00', id: 'ATMsg_1', linkId: 'l1' });
export const ussdForm = (phone: string, text: string, session = 'ATUid_1'): string =>
  form({ sessionId: session, serviceCode: '*384#', phoneNumber: phone, text, networkCode: '99999' });

/** The real wiring (real apps), with a fake fetch and an in-memory store. */
export function realSetup(env: Record<string, string> = { ...ENV }) {
  const f = fakeFetch();
  const store = new MemoryStore();
  const clock = new TestClock(1_000_000);
  const deps = createDeps(env, { store, clock, fetch: f.fetch });
  const handle = createHandler(deps);
  const call = (method: string, path: string, query: Record<string, string>, body: unknown): Promise<HandlerResponse> =>
    handle({ method, path, query, headers: {}, body });
  const post = (path: string, body: unknown, ...rest: [secret?: string | undefined]) => {
    const secret = rest.length === 0 ? SECRET : rest[0];
    return call('POST', path, secret === undefined ? {} : { secret }, body);
  };
  return { handle, post, call, calls: f.calls, store, clock, deps };
}

/** A hook with a stub processor, for property tests. */
export function stubSetup(opts: {
  respond?: (inbound: InboundMessage) => OutboundMessage[];
  logger?: SafeLogger;
  secret?: string | undefined;
  /** Make every Africa's Talking send fail with HTTP 500. */
  failSend?: boolean;
}) {
  const f = fakeFetch();
  if (opts.failSend) {
    const inner = f.fetch;
    f.fetch = (async (...a: Parameters<typeof fetch>) => {
      await inner(...a);
      return new Response('{}', { status: 500 });
    }) as typeof fetch;
  }
  const processed: InboundMessage[] = [];
  const secret = 'secret' in opts ? opts.secret : SECRET;
  const logger = opts.logger ?? new ProductionLogger({ info: () => {}, error: () => {} });
  const app: HandlerApp = {
    id: 'stub',
    name: 'Stub',
    processor: {
      process: async (inbound) => {
        processed.push(inbound);
        return opts.respond ? opts.respond(inbound) : [];
      },
    },
  };
  const hooks: HookDeps = {
    sms: new SmsAdapter({ username: 'sandbox', apiKey: 'k', ...(secret ? { webhookSecret: secret } : {}), fetch: f.fetch }),
    ussd: new UssdAdapter(secret ? { webhookSecret: secret } : {}),
    apps: new Map([['stub', app]]),
    logger,
    newId: (() => {
      let n = 0;
      return () => `id-${++n}`;
    })(),
  };
  const handle = createHandler({
    apps: new Map(),
    collectors: new Map(),
    limitHits: new Map(),
    traceEnabled: false,
    logger,
    newId: () => 'x',
    requireToken: false,
    hooks,
  });
  const post = (kind: 'sms' | 'ussd', body: unknown, query: Record<string, string>): Promise<HandlerResponse> =>
    handle({ method: 'POST', path: `/hook/${kind}/stub`, query, headers: {}, body } satisfies HandlerRequest);
  return { post, calls: f.calls, processed };
}
