/**
 * A ChannelAdapter for the handset that records outbound SMS in memory and sends nothing.
 *
 * Blackout Line sends family invitations and check-ins through its `sms` dependency. In the
 * handset those must be testable but must never reach a phone, so this adapter keeps the last
 * few messages in memory and returns success. It has no network code and no other output:
 * messages are never logged, never written to the store and never returned by any route.
 * (How the handset could show them is a separate decision, D6c of the blackout-line spec.)
 */
import type {
  ChannelAdapter,
  DeliveryReportResult,
  DeliveryStatus,
  OutboundMessage,
  SendResult,
  WebhookResult,
} from '@ghostline/kit';

/** Oldest messages are dropped past this, so a public demo server cannot grow without bound. */
export const RECORDING_LIMIT = 100;

export class RecordingSms implements ChannelAdapter {
  readonly channel = 'sms' as const;
  private readonly log: OutboundMessage[] = [];
  private counter = 0;

  /** The messages that "were sent", oldest first. A copy. */
  get sent(): readonly OutboundMessage[] {
    return [...this.log];
  }

  async send(message: OutboundMessage): Promise<SendResult> {
    this.log.push({ to: message.to, text: message.text });
    if (this.log.length > RECORDING_LIMIT) this.log.shift();
    this.counter += 1;
    return { ok: true, messageId: `recorded-${this.counter}` };
  }

  parseWebhook(): WebhookResult {
    return { ok: false, error: { code: 'UNSUPPORTED', message: 'The recording adapter has no webhook.' } };
  }

  receiveDeliveryReport(): DeliveryReportResult {
    return { ok: false, error: { code: 'UNSUPPORTED', message: 'The recording adapter has no delivery reports.' } };
  }

  onDeliveryStatus(_handler: (status: DeliveryStatus) => void): () => void {
    return () => {};
  }
}
