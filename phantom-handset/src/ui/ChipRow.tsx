import { useId } from 'react';
import { handsetConfig } from '../config/handset-config';
import type { Chip } from '../chips/chips';

const { chips: copy } = handsetConfig.copy;

export interface ChipRowProps {
  chips: readonly Chip[];
  /** A request is in flight. Chips ignore clicks so a double click sends once. */
  busy: boolean;
  /** Chip ids that cannot be used now (scripted mode without a matching reply). */
  unavailable: ReadonlySet<string>;
  onChip(chip: Chip): void;
}

/** Real buttons with text labels. `aria-disabled` keeps them focusable, with the reason as text. */
export function ChipRow({ chips, busy, unavailable, onChip }: ChipRowProps) {
  const hintId = useId();
  const anyUnavailable = chips.some((c) => unavailable.has(c.id));
  return (
    <div className="chips" role="group" aria-label={copy.groupLabel}>
      <p className="chips__title" aria-hidden="true">
        {copy.groupLabel}
      </p>
      <ul className="chips__list">
        {chips.map((chip) => {
          const off = busy || unavailable.has(chip.id);
          return (
            <li key={chip.id}>
              <button
                type="button"
                className="chip"
                aria-disabled={off}
                {...(unavailable.has(chip.id) ? { 'aria-describedby': hintId } : {})}
                onClick={() => {
                  if (!off) onChip(chip);
                }}
              >
                {chip.label}
              </button>
            </li>
          );
        })}
      </ul>
      <p id={hintId} className="chips__hint" role="status">
        {anyUnavailable ? copy.scriptedHint : busy ? copy.busyHint : ''}
      </p>
    </div>
  );
}
