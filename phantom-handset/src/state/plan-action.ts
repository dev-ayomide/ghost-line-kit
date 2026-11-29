/**
 * The plan for any action, including the chip actions. A chip action plans what the Call key
 * would plan after the chip has put its text on screen, so chips and keys share one send path.
 */
import type { HandsetConfig } from '../config/handset-config';
import { planCall, planForAction, type Plan } from './plan';
import { reduce, type HandsetAction, type HandsetState } from './reducer';

export function planFor(state: HandsetState, action: HandsetAction, config: HandsetConfig): Plan {
  if (action.type === 'quickSend' || action.type === 'quickDial') {
    return planCall(reduce(state, action, config), config);
  }
  return planForAction(state, action, config);
}
