import { useCallback, useEffect, useRef, useState } from 'react';
import { handsetConfig } from '../config/handset-config';
import type { UseAutoplay } from '../state/useAutoplay';
import type { UseHandset } from '../state/useHandset';
import { Lcd } from '../ui/Lcd';
import type { HeroPlan } from './hero';

const hero = handsetConfig.copy.landing.hero;

export type HeroPhase = 'idle' | 'running' | 'paused' | 'done';

export interface HeroController {
  phase: HeroPhase;
  play(): void;
  pause(): void;
}

/**
 * Runs the hero replay once. It starts by itself unless Reduced_Motion is set, stops on the last
 * frame and never loops. Only the latest run may set the phase, so a restart (or React's double
 * effect in development) cannot leave a wrong label.
 */
export function useHeroDemo(plan: HeroPlan | undefined, autoplay: UseAutoplay, reducedMotion: boolean): HeroController {
  const [phase, setPhase] = useState<HeroPhase>('idle');
  const runId = useRef(0);
  const stopped = useRef(false);
  const latest = useRef(autoplay);
  latest.current = autoplay;

  const play = useCallback(() => {
    if (!plan) return;
    const id = ++runId.current;
    stopped.current = false;
    setPhase('running');
    void latest.current.start(plan.fixture.id).then(() => {
      if (id !== runId.current) return;
      setPhase(stopped.current ? 'paused' : 'done');
    });
  }, [plan]);

  const pause = useCallback(() => {
    stopped.current = true;
    latest.current.stop();
  }, []);

  useEffect(() => {
    if (plan && !reducedMotion) play();
    return () => {
      runId.current++;
      latest.current.stop();
    };
    // Starts once per plan. A later change of the reduced-motion setting does not start it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan]);

  return { phase, play, pause };
}

export interface HeroDemoProps {
  handset: UseHandset;
  plan: HeroPlan | undefined;
  controller: HeroController;
  reducedMotion: boolean;
}

/** A small phone screen that plays a scripted conversation, with Pause/Play and a text transcript. */
export function HeroDemo({ handset, plan, controller, reducedMotion }: HeroDemoProps) {
  if (!plan) return null;
  const { phase } = controller;
  const last = plan.lines[plan.lines.length - 1];
  // With reduced motion the screen stays still until the visitor presses Play: show the last frame as text.
  const staticFrame = reducedMotion && phase === 'idle';
  const running = phase === 'running';
  const label = running ? hero.pause : phase === 'done' ? hero.replay : hero.play;
  return (
    <section className="hero-demo" aria-label={hero.label}>
      <p className="hero-demo__label">{handsetConfig.copy.demoLabel}</p>
      <div className="hero-demo__screen">
        {staticFrame && last ? (
          <div className="hero-demo__static">
            <p>
              {hero.youSent} {last.input}
            </p>
            <p>{hero.reply}</p>
            <p className="hero-demo__reply">{last.replies.join('\n')}</p>
          </div>
        ) : (
          <Lcd view={handset.view} busy={handset.state.busy} />
        )}
      </div>
      <button type="button" className="hero-demo__toggle" onClick={running ? controller.pause : controller.play}>
        {label}
      </button>
      <section className="sr-only" aria-label={hero.transcriptLabel}>
        <ol>
          {plan.lines.map((line, i) => (
            <li key={i}>
              {hero.youSent} {line.input}. {hero.reply} {line.replies.join(' ')}
            </li>
          ))}
        </ol>
      </section>
    </section>
  );
}
