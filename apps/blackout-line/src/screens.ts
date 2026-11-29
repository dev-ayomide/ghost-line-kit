// USSD screens built with the kit's menu functions. Pure. Each screen is at most 140 characters,
// also when the Simulation marker (16 characters) is added in front.
import { renderMenuScreen, renderMenuScreens } from '@ghostline/kit';
import type { BlackoutConfig } from './app.config.ts';
import { fill } from './copy.ts';

function render(title: string, labels: readonly string[], back: string, menu: string): string {
  const options = labels.map((label, i) => ({ label, value: String(i + 1) }));
  const cfg = { title, backLabel: back, menuLabel: menu };
  return renderMenuScreens(options, cfg)[0] ?? renderMenuScreen([], 0, cfg);
}

/** The root menu. In Simulation `0` reads Exit and ends the Simulation. */
export function rootScreen(config: BlackoutConfig, sim: boolean): string {
  const title = sim ? config.copy.ussdRootTitleSim : config.copy.ussdRootTitle;
  return render(title, config.menu.root, sim ? config.menu.exit : config.menu.back, config.menu.menu);
}

export function familyScreen(config: BlackoutConfig): string {
  return render(config.menu.familyTitle, config.menu.family, config.menu.back, config.menu.menu);
}

/** `1 Send  2 Cancel` for a check-in. */
export function confirmScreen(config: BlackoutConfig, kind: 'ok' | 'help', n: number): string {
  const title = fill(kind === 'ok' ? config.copy.ciConfirmOk : config.copy.ciConfirmHelp, { n });
  return render(title, config.menu.confirm, config.menu.back, config.menu.menu);
}

/** A screen that asks for typed input. */
export function promptScreen(config: BlackoutConfig, prompt: string): string {
  return render(prompt, [], config.menu.back, config.menu.menu);
}
