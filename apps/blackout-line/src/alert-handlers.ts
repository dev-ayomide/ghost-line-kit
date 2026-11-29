// The ZIP, NEXT and SHELTER handlers. Replies start with the action, then the source, and always
// carry the official line. A failure to check is never reported as "no alerts".
import { markerReserve, withMarker } from './marker.ts';
import { LIMITS } from '@ghostline/kit';
import { summaryCtx } from './app.config.ts';
import { fill } from './copy.ts';
import { utcTime, type Handler, type HandlerCtx, type ToolDeps } from './context.ts';
import { distanceMiles, nearestShelter } from './geo.ts';
import { getAlerts } from './sources.ts';
import { renderAlerts, type RenderOpts } from './summary.ts';
import { parseZip } from './zip.ts';
import { loadZipRecord, saveZipRecord } from './zip-record.ts';


/** The first token of the message that is a ZIP (`ALERTS 77002` or `77002`). */
export function zipIn(text: string): string | undefined {
  for (const token of text.trim().split(/\s+/)) {
    const zip = parseZip(token);
    if (zip !== undefined) return zip;
  }
  return undefined;
}

const isUssd = (ctx: HandlerCtx): boolean => ctx.channel === 'ussd';

function official(deps: ToolDeps): Record<string, string> {
  return { official: deps.config.officialLine };
}

/** The ask-for-a-ZIP reply. */
export function askZip(deps: ToolDeps, ctx: HandlerCtx): string {
  const t = isUssd(ctx) ? deps.config.copy.askZipUssd : deps.config.copy.askZip;
  return fill(t, official(deps));
}

/** Renders one page of alerts for a ZIP starting at `offset`, and moves the page cursor. */
async function respond(deps: ToolDeps, ctx: HandlerCtx, zip: string, offset: number): Promise<string> {
  const { config } = deps;
  const copy = config.copy;
  const ussd = isUssd(ctx);
  const res = await getAlerts(deps, zip, ctx.sim);

  if (res.kind === 'unknown_zip') {
    return fill(ussd ? copy.alertsUnknownZipUssd : copy.alertsUnknownZip, { zip, ...official(deps) });
  }
  if (res.kind === 'unavailable') {
    return fill(ussd ? copy.alertsUnavailableUssd : copy.alertsUnavailable, { zip, ...official(deps) });
  }

  const ageText =
    res.ageMs === undefined ? '' : fill(copy.alertsAge, { n: Math.max(1, Math.round(res.ageMs / 60_000)) });
  const ctxSummary = summaryCtx(config, res.source);

  if (res.kind === 'none') {
    const base = fill(ussd ? copy.alertsNoneUssd : copy.alertsNone, {
      zip,
      time: utcTime(ctx.now),
      source: ctxSummary.sourceLine,
      ...official(deps),
    });
    return ageText === '' ? base : `${base}${ussd ? ' ' : '\n'}${ageText}`;
  }

  const page = res.alerts.slice(offset);
  if (page.length === 0) return fill(copy.alertsNoMore, official(deps));

  const reserve = markerReserve(ctx.sim, ctx.channel, copy) + ctx.suffix.length + (ageText !== '' && !ussd ? ageText.length + 1 : 0);
  const opts: RenderOpts = {
    replyBudget:
      LIMITS.reply.maxPreferredSegments * LIMITS.sms.gsm7.concatSegment - 1 - LIMITS.reply.nextStepMaxLength,
    perAlertMax: config.limits.perAlertSegments * LIMITS.sms.gsm7.concatSegment,
    maxShown: config.limits.pageSize,
    trailer: (n) => fill(copy.alertsMore, { n }),
    nextStep: config.nextStep,
    reserve,
    wrap: (t) => withMarker(`${t}${ageText === '' ? '' : `\n${ageText}`}${ctx.suffix}`, ctx.sim, ctx.channel, copy),
    ussdScreen: LIMITS.ussd.screenSoftTarget,
    // On USSD the age takes the hint's place: it must be stated, the hint is optional.
    ussdHint: ageText !== '' ? ageText : ctx.sim ? '' : copy.ussdHint,
  };
  const { text, shown } = renderAlerts(page, ctxSummary, ctx.channel, opts);
  await saveZipRecord(deps, ctx.phone, zip, offset + shown);
  return ageText !== '' && !ussd ? `${text}\n${ageText}` : text;
}

/** A ZIP in the message, or the saved ZIP, gets the active alerts. */
export function alertsHandler(deps: ToolDeps): Handler {
  return async (ctx) => {
    const zip = zipIn(ctx.text) ?? (await loadZipRecord(deps, ctx.phone))?.zip;
    if (zip === undefined) return askZip(deps, ctx);
    await saveZipRecord(deps, ctx.phone, zip, 0);
    return respond(deps, ctx, zip, 0);
  };
}

/** NEXT: the next page of alerts for the saved ZIP. */
export function nextHandler(deps: ToolDeps): Handler {
  return async (ctx) => {
    const rec = await loadZipRecord(deps, ctx.phone);
    if (rec === undefined) return askZip(deps, ctx);
    return respond(deps, ctx, rec.zip, Math.max(0, Math.floor(rec.offset) || 0));
  };
}

/** SHELTER: the nearest listed shelter. The list is a labelled demo list unless another source is injected. */
export function shelterHandler(deps: ToolDeps): Handler {
  return async (ctx) => {
    const { config } = deps;
    const copy = config.copy;
    const ussd = isUssd(ctx);
    const typed = zipIn(ctx.text);
    const zip = typed ?? (await loadZipRecord(deps, ctx.phone))?.zip;
    if (zip === undefined) return askZip(deps, ctx);
    if (typed !== undefined) await saveZipRecord(deps, ctx.phone, zip, 0);

    const located = deps.locateZip(zip);
    const point = located ?? (ctx.sim ? config.simulationPoint : undefined);
    if (point === undefined) {
      return fill(ussd ? copy.alertsUnknownZipUssd : copy.alertsUnknownZip, { zip, ...official(deps) });
    }
    const notice = ussd ? (deps.shelters.ussdLabel ?? deps.shelters.label) : deps.shelters.label;
    const nearest = nearestShelter(point, deps.shelters.shelters);
    const miles = nearest === undefined ? Number.POSITIVE_INFINITY : distanceMiles(point, nearest);
    if (nearest === undefined || miles > config.limits.shelterMaxMiles) {
      return fill(ussd ? copy.shelterNoneUssd : copy.shelterNone, {
        zip,
        notice,
        info: config.infoNumber,
        ...official(deps),
      });
    }
    return fill(ussd ? copy.shelterGoUssd : copy.shelterGo, {
      name: nearest.name,
      address: nearest.address,
      distance: miles.toFixed(1),
      notice,
      info: config.infoNumber,
      ...official(deps),
    });
  };
}
