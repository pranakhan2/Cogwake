// What the player should know about the land a producer works: how full its
// reach is, whether the land will hold at the rate it is being worked, and
// the next sensible step if it will not. Reads the simulation's own outlook
// (see stockOutlookOf), so the words follow the rules exactly.

import type { GameData } from '../../game-data';
import { stockOutlookOf, type Building, type GameState, type StockOutlook } from '../../simulation';
import { landStockText } from '../text';

export interface LandStockReport {
  readonly title: string;
  /** Stock in reach as a share of full, from 0 to 1. */
  readonly shareOfFull: number;
  readonly verdict: string;
  readonly tone: 'normal' | 'good' | 'warning';
  /** What would help, when the land will not hold; null when all is well. */
  readonly advice: string | null;
}

/** A change smaller than this share of full per minute counts as holding steady. */
const steadySharePerMinute = 0.005;
/** A patch this close to full with almost nothing taken is standing untouched. */
const untouchedShare = 0.97;
const untouchedHarvestPerMinute = 0.2;
/** The settling share is mentioned only when it lies this far below where the patch is now. */
const settlingWorthMentioningShare = 0.03;
const percent = 100;

/** The report for a producer that works the land, once the simulation has measured it; null otherwise. */
export function landStockReportFor(state: GameState, data: GameData, producer: Building): LandStockReport | null {
  const outlook = stockOutlookOf(state, data, producer);
  if (outlook === null) {
    return null;
  }
  const terrain = outlook.ground.terrain;
  const shareOfFull = outlook.fullStock > 0 ? outlook.stock / outlook.fullStock : 0;
  const title = landStockText.title(terrain);
  if (outlook.fullStock <= 0) {
    return { title, shareOfFull, verdict: landStockText.noGroundLeft(terrain), tone: 'warning', advice: landStockText.restIt(terrain) };
  }
  if (outlook.pace <= 0) {
    return { title, shareOfFull, verdict: landStockText.stopped(terrain), tone: 'warning', advice: helpFor(outlook, landStockText.restIt(terrain)) };
  }
  const slowing = outlook.pace < 1 ? `${landStockText.slowing(Math.round(outlook.pace * percent))} ` : '';
  const losingPerMinute = -outlook.stockChangePerMinute;
  if (outlook.settlesAtShare === null && losingPerMinute > 0) {
    const minutesLeft = Math.max(1, Math.round(outlook.stock / losingPerMinute));
    const verdict = slowing + landStockText.outrunning(terrain, minutesLeft);
    return { title, shareOfFull, verdict, tone: 'warning', advice: helpFor(outlook, landStockText.outrunningAlone(terrain)) };
  }
  if (outlook.pace < 1) {
    const verdict = landStockText.workedDown(terrain, Math.round(outlook.pace * percent));
    return { title, shareOfFull, verdict, tone: 'warning', advice: helpFor(outlook, landStockText.restIt(terrain)) };
  }
  return { title, shareOfFull, ...sustainableVerdict(outlook, shareOfFull) };
}

/** The verdict for land worked at full speed that will hold at this rate. */
function sustainableVerdict(outlook: StockOutlook, shareOfFull: number): Pick<LandStockReport, 'verdict' | 'tone' | 'advice'> {
  const terrain = outlook.ground.terrain;
  const changeShare = outlook.stockChangePerMinute / outlook.fullStock;
  if (shareOfFull >= untouchedShare && outlook.harvestPerMinute < untouchedHarvestPerMinute) {
    return { verdict: landStockText.standingFull(terrain), tone: 'good', advice: null };
  }
  if (changeShare > steadySharePerMinute) {
    return { verdict: landStockText.recovering(terrain), tone: 'good', advice: null };
  }
  const settlesAt = outlook.settlesAtShare;
  if (settlesAt !== null && changeShare < -steadySharePerMinute && settlesAt < shareOfFull - settlingWorthMentioningShare) {
    return { verdict: landStockText.settling(terrain, Math.round(settlesAt * percent)), tone: 'normal', advice: null };
  }
  return { verdict: landStockText.asFastAsItGrows(terrain), tone: 'good', advice: null };
}

/** Crowding is the likeliest cause, so it is named first when other producers share the patch. */
function helpFor(outlook: StockOutlook, otherwise: string): string {
  const others = outlook.sharingProducerIds.length;
  return others > 0 ? landStockText.crowded(outlook.ground.terrain, others) : otherwise;
}
