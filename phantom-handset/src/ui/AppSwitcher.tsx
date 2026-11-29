import { useRef, type KeyboardEvent } from 'react';
import { handsetConfig } from '../config/handset-config';

const { switcher: copy } = handsetConfig.copy;

/** Which tab a key moves to, or undefined when the key is not a tab key. Wraps at both ends. */
export function nextTabIndex(key: string, index: number, count: number): number | undefined {
  if (count <= 0) return undefined;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (index + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return undefined;
  }
}

export interface AppSwitcherProps {
  apps: readonly { id: string; name: string }[];
  activeApp: string;
  /** The id of the region the tabs control (the phone stage). */
  controls: string;
  onSelect(appId: string): void;
}

/** Two tabs above the phone. Arrow keys move and select, only the selected tab is in the Tab order. */
export function AppSwitcher({ apps, activeApp, controls, onSelect }: AppSwitcherProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const next = nextTabIndex(e.key, index, apps.length);
    if (next === undefined) return;
    e.preventDefault();
    const app = apps[next];
    if (!app) return;
    onSelect(app.id);
    refs.current[next]?.focus();
  };
  return (
    <div className="switcher" role="tablist" aria-label={copy.label}>
      {apps.map((app, i) => {
        const selected = app.id === activeApp;
        return (
          <button
            key={app.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            className="switcher__tab"
            aria-selected={selected}
            aria-controls={controls}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(app.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {app.name}
          </button>
        );
      })}
    </div>
  );
}
