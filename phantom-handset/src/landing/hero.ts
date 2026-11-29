/**
 * The hero demo's script: a few steps of an existing Fixture, chosen in Handset_Config. Pure.
 * The replies are the fixture's own, so the demo cannot say anything the replays do not.
 */
import type { HandsetConfig } from '../config/handset-config';
import { matchStep, type Fixture } from '../fixtures/schema';

export interface HeroLine {
  input: string;
  replies: string[];
}
export interface HeroPlan {
  /** A copy of the fixture with only the chosen steps, in the configured order. */
  fixture: Fixture;
  lines: HeroLine[];
}

/** Undefined when the app has no fixture or none of the steps exist, so the hero shows no demo. */
export function heroPlan(
  fixtures: readonly Fixture[],
  hero: Pick<HandsetConfig['copy']['landing']['hero'], 'appId' | 'steps'>,
): HeroPlan | undefined {
  const fixture = fixtures.find((f) => f.appId === hero.appId);
  if (!fixture) return undefined;
  const steps = [];
  for (const want of hero.steps) {
    const step = matchStep(fixture, want.kind, want.input);
    if (step) steps.push(step);
  }
  if (steps.length === 0) return undefined;
  return {
    fixture: { ...fixture, id: `${fixture.id}-hero`, steps },
    lines: steps.map((s) => ({ input: s.when.input, replies: s.replies.map((r) => r.text) })),
  };
}
