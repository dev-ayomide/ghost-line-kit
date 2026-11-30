/**
 * Africa's Talking webhook logic for SMS and USSD. Pure given its deps: the adapters, the app
 * processors and the logger are injected, so tests use a fake fetch and nothing calls the network.
 *
 * Order (fail closed): secret (401), app lookup (404), payload (400), processor, reply.
 * The adapter checks the secret before it reads the body, so a bad secret never reaches zod.
 * Replies go only to the inbound sender. Nothing here logs a body, a secret or a full number.
 */
import type { SafeLogger, SmsAdapter, UssdAdapter, WebhookResult } from '@ghostline/kit';
import { formatResponse } from '@ghostline/kit';
import { normaliseBody } from './form-body.js';
import type { HandlerApp, HandlerRequest, HandlerResponse } from './handler.js';

export interface HookDeps {
  sms: SmsAdapter;
  ussd: UssdAdapter;
  apps: ReadonlyMap<string, HandlerApp>;
  logger: SafeLogger;
  newId: () => string;
  /** Called with the message id when the request is finished (clean-up of per-message maps). */
  done?: (messageId: string) => void;
}

export const HOOK_COPY = {
  ussdEmpty: 'Too many messages. Wait and try again.',
  ussdError: 'Something went wrong. Try again.',
  unauthorized: 'Request rejected.',
  unknownApp: 'That app is not available.',
  invalid: 'Invalid request.',
  unavailable: 'Not available.',
  internal: 'Something went wrong. Try again.',
} as const;

const TEXT_HEADERS = { 'content-type': 'text/plain; charset=utf-8' };
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

function jsonError(status: number, code: string, message: string, extra: Record<string, string> = {}): HandlerResponse {
  return { status, headers: { ...JSON_HEADERS, ...extra }, body: { error: { code, message } } };
}

function parse(kind: 'sms' | 'ussd', req: HandlerRequest, deps: HookDeps): WebhookResult {
  const adapter = kind === 'sms' ? deps.sms : deps.ussd;
  return adapter.parseWebhook({ body: normaliseBody(req.body), query: req.query, headers: req.headers });
}

export async function handleHook(
  kind: 'sms' | 'ussd',
  appId: string,
  req: HandlerRequest,
  deps: HookDeps,
  cors: Record<string, string> = {},
): Promise<HandlerResponse> {
  const log = (event: string, messageId?: string, phone?: string, len?: number): void => {
    try {
      deps.logger.info({
        event,
        ...(messageId !== undefined ? { messageId } : {}),
        ...(phone !== undefined ? { phoneNumber: phone } : {}),
        ...(len !== undefined ? { messageLength: len } : {}),
      });
    } catch {
      // Logging must never break a request.
    }
  };
  let messageId: string | undefined;
  try {
    const parsed = parse(kind, req, deps);
    if (!parsed.ok && parsed.error.code === 'UNAUTHORIZED') {
      log('HOOK_REJECTED');
      return jsonError(401, 'UNAUTHORIZED', HOOK_COPY.unauthorized, cors);
    }
    const app = deps.apps.get(appId);
    if (!app) return jsonError(404, 'UNKNOWN_APP', HOOK_COPY.unknownApp, cors);
    if (!parsed.ok) return jsonError(400, 'INVALID_PAYLOAD', HOOK_COPY.invalid, cors);

    messageId = deps.newId();
    // A real USSD session starts with empty text (the dial itself). Open the main menu, as the
    // handset's "Dial" does. Later screens arrive as "1*2"; the adapter already keeps the last choice.
    const inboundText = kind === 'ussd' && parsed.inbound.text === '' ? 'MENU' : parsed.inbound.text;
    const inbound = { ...parsed.inbound, text: inboundText, messageId };
    log(kind === 'sms' ? 'HOOK_SMS_INBOUND' : 'HOOK_USSD_INBOUND', messageId, inbound.from, parsed.inbound.text.length);
    const out = await app.processor.process(inbound);

    if (kind === 'sms') {
      let failed = 0;
      let total = 0;
      for (const m of out) {
        total += m.text.length;
        // The recipient is always the sender. No other path to send exists here.
        const r = await deps.sms.send({ to: inbound.from, text: m.text });
        if (!r.ok) failed += 1;
      }
      log('HOOK_REPLIED', messageId, inbound.from, total);
      if (failed > 0) deps.logger.error({ error: 'HOOK_SEND_FAILED', messageId });
      return { status: 200, headers: { ...TEXT_HEADERS, ...cors }, body: '' };
    }

    const first = out[0];
    const message = first
      ? { ...first, to: inbound.from }
      : { to: inbound.from, text: HOOK_COPY.ussdEmpty, endSession: true };
    const sent = await deps.ussd.send(message);
    const text =
      sent.ok && sent.responseText !== undefined
        ? sent.responseText
        : formatResponse({ to: inbound.from, text: HOOK_COPY.ussdError, endSession: true });
    log('HOOK_REPLIED', messageId, inbound.from, text.length);
    return { status: 200, headers: { ...TEXT_HEADERS, ...cors }, body: text };
  } catch {
    if (kind === 'ussd') {
      const text = formatResponse({ to: '', text: HOOK_COPY.ussdError, endSession: true });
      return { status: 200, headers: { ...TEXT_HEADERS, ...cors }, body: text };
    }
    return jsonError(500, 'INTERNAL', HOOK_COPY.internal, cors);
  } finally {
    if (messageId !== undefined) {
      try {
        deps.done?.(messageId);
      } catch {
        // ignore
      }
    }
  }
}
