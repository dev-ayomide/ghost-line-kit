/**
 * One plain-English line per trace step. Pure and total: every event gets a non-empty label of at
 * most 80 characters. Labels come from Handset_Config. The label never echoes the free text of a
 * title or summary, so it cannot show a number or a message body. The raw title and summary stay
 * in the panel's collapsible details.
 */
import type { HandsetTraceEvent } from '../../shared/api';
import type { HandsetConfig } from '../config/handset-config';

export const LABEL_MAX = 80;

type PlainCopy = HandsetConfig['copy']['trace']['plain'];

/** Names that could hit Object.prototype members must not read from the table. */
const own = (table: Readonly<Record<string, string>>, key: string): string | undefined =>
  Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;

export function plainLabel(
  event: Pick<HandsetTraceEvent, 'type' | 'title' | 'tool' | 'ok'>,
  copy: PlainCopy,
): string {
  let label: string | undefined;
  switch (event.type) {
    case 'tool_call':
      label = (event.tool !== undefined ? own(copy.tools, event.tool) : undefined) ?? copy.toolFallback;
      break;
    case 'tool_result':
      label = event.ok === false ? copy.resultFailed : copy.resultOk;
      break;
    case 'reasoning': {
      for (const rule of copy.reasoning) {
        const m = rule.pattern.exec(event.title);
        if (m) {
          label = rule.label.replace('{1}', (m[1] ?? '').replace(/_/g, ' ').trim());
          break;
        }
      }
      label ??= copy.reasoningFallback;
      break;
    }
  }
  const out = (label ?? copy.reasoningFallback).slice(0, LABEL_MAX).trim();
  return out === '' ? copy.reasoningFallback : out;
}
