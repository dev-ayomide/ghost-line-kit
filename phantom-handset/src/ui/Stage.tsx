import { chipHasScriptedReply, chipsFor, type Chip } from '../chips/chips';
import { handsetConfig } from '../config/handset-config';
import { TracePanel, buildTraceGroups } from '../trace/TracePanel';
import { useAutoplay } from '../state/useAutoplay';
import { sliceOf } from '../state/selectors';
import { useHandset } from '../state/useHandset';
import { useReducedMotion } from '../state/useReducedMotion';
import { AppSwitcher } from './AppSwitcher';
import { AutoplayControls } from './AutoplayControls';
import { ChipRow } from './ChipRow';
import { PhoneContainer } from './PhoneContainer';
import { SplitView } from './SplitView';
const { copy } = handsetConfig;
/** Self-contained demo stage: phone, Autoplay, trace panel and split layout. */
export function Stage() {
  const handset = useHandset();
  const { state } = handset;
  const reducedMotion = useReducedMotion();
  const autoplay = useAutoplay({
    act: handset.act,
    getState: handset.getState,
    fixtures: handset.fixtures,
    reducedMotion,
  });
  const scripted = state.mode === 'scripted';
  // A scripted Blackout Line reply must never look like a live alert (R12.3).
  const replayFrame = scripted && state.activeApp === 'blackout-line';
  const profile = handsetConfig.apps.find((a) => a.id === state.activeApp);
  const chips = profile ? chipsFor(profile, copy.chips) : [];
  const fixture = handset.fixtures.find((f) => f.appId === state.activeApp);
  const unavailable = new Set(
    scripted ? chips.filter((c) => !chipHasScriptedReply(c, fixture)).map((c) => c.id) : [],
  );
  const onChip = (chip: Chip): void => {
    void handset.act(chip.kind === 'dial' ? { type: 'quickDial', code: chip.value } : { type: 'quickSend', text: chip.value });
  };
  // Switching apps ends an open USSD session of the app being left, as the End key does.
  const onSelectApp = (appId: string): void => {
    if (appId === state.activeApp) return;
    void (async () => {
      const now = handset.getState();
      if (!now.busy && sliceOf(now, now.activeApp).ussd) await handset.act({ type: 'end' });
      await handset.act({ type: 'selectApp', appId });
    })();
  };
  const phone = (
    <div className="stage__play">
      <div className="stage__phone-col">
        <AppSwitcher
          apps={handsetConfig.apps}
          activeApp={state.activeApp}
          controls="phone-stage"
          onSelect={onSelectApp}
        />
        <div
          className={`replay${replayFrame ? ' replay--on' : ''}`}
          {...(replayFrame ? { role: 'group', 'aria-label': copy.stage.replayFrameLabel } : {})}
        >
          {replayFrame ? <p className="replay__banner">{copy.stage.replayBanner}</p> : null}
          <PhoneContainer handset={handset} />
        </div>
      </div>
      <ChipRow chips={chips} busy={state.busy} unavailable={unavailable} onChip={onChip} />
    </div>
  );
  return (
    <section id="phone-stage" className="stage" aria-label={copy.stage.label}>
      <SplitView
        split={state.splitView}
        onToggle={() => void handset.act({ type: 'toggleSplit' })}
        controls={
          <AutoplayControls
            mode={state.mode}
            autoplay={autoplay}
            fixtures={handset.fixtures}
            activeApp={state.activeApp}
            onSwitchToScripted={() => handset.switchMode('scripted')}
          />
        }
        phone={phone}
        trace={<TracePanel groups={buildTraceGroups(state)} reducedMotion={reducedMotion} />}
      />
    </section>
  );
}
