// Railway and road steps the goal advice offers wherever they are needed:
// draw a line of track (a nudge: where to start, a far point to draw out
// past and where to bring it back; the player draws it) or lay a road, carry
// on a line left short, put up a station, buy or lengthen a train, and wait
// while the builders work. Each checks the step with the rules' own preview
// first, so the goal card never offers what would be refused, and turns a
// shortfall into advice about it (see payOrSaveUp).

import type { GameData, ResourceAmounts, ResourceKind, WagonKind } from '../../game-data';
import {
  chebyshevDistanceTiles,
  dormantLinesOf,
  mostStoredOnIsland,
  sideLoopRouterFor,
  previewRoad,
  wakingContextOf,
  wakingOutlookOf,
  previewStation,
  previewTrainPurchase,
  previewTrainRefit,
  type GameState,
  type IslandId,
  type LoopRailway,
  type LoopTrain,
  type StretchPlan,
  type TileCoordinate,
  type Works,
  type WorksKind,
} from '../../simulation';
import { roundedUpToFiveSeconds } from '../queries/construction';
import { worksReportOf } from '../queries/worksReport';
import { describeAmounts, amountsAsList } from '../queries/affordability';
import { wakingRefusalWords } from '../feedback/refusalWords';
import { guidanceText } from '../text';
import { payOrSaveUp, problem, step, waiting } from './adviceBuilders';
import type { Advice, AdviceId } from './adviceTypes';
import { homeLoopPlanOf } from './homeLoopPlan';
import { rememberedWhileGroundStands, type Search } from './rememberedSearches';

/** The first train's wagons: goods to fetch, and seats for workers riding to far workplaces. */
export const firstTrainWagons: readonly WagonKind[] = ['goodsWagon', 'passengerCarriage'];
/** Once the harbour wants goods too, three goods wagons and the carriage. */
export const longerTrainWagons: readonly WagonKind[] = ['goodsWagon', 'goodsWagon', 'goodsWagon', 'passengerCarriage'];

export function worksUnderWay(state: GameState, islandId: IslandId, kinds: readonly WorksKind[]): Works[] {
  return Object.values(state.works).filter((works) => works.islandId === islandId && kinds.includes(works.kind));
}

/** A wait while the works finish, quoting the longest of them; null when none are under way. */
export function adviceWhileWorksUnderWay(
  state: GameState,
  data: GameData,
  works: readonly Works[],
  id: AdviceId,
  describe: (secondsToGo: number) => string,
): Advice | null {
  if (works.length === 0) {
    return null;
  }
  const longest = Math.max(...works.map((each) => worksReportOf(state, data, each).secondsToGo));
  return waiting(id, describe(roundedUpToFiveSeconds(Number.isFinite(longest) ? longest : 0)));
}

/**
 * Draw a line like the one the guidance has in mind (the island's first
 * loop, or a side loop from track back to track): the track tool with where
 * to start, the far point `towards` and where to bring it back, or what to
 * do about paying for such a line. Null when the rules would refuse that
 * line for any reason but cost, or it would not wake once built.
 */
export function adviceToDrawTrack(state: GameState, data: GameData, id: AdviceId, text: string, line: StretchPlan, towards: TileCoordinate): Advice | null {
  const from = line.lineTiles[0];
  const backTo = line.lineTiles[line.lineTiles.length - 1];
  const wouldWake = line.outlook === null || line.outlook.kind === 'wakes';
  if (line.islandId === null || from === undefined || backTo === undefined || !wouldWake || !line.refusals.every((refusal) => refusal.reason === 'cannotAfford')) {
    return null;
  }
  return payForTrack(state, data, step(id, text, { kind: 'drawTrack', from, towards, backTo }), line.islandId, line.cost);
}

/** With this share of what the stores can hold, there is enough for a worthwhile stretch of a line too dear to pay for whole. */
const shareOfFullStoresForAStretch = 0.5;

/**
 * Draw the track once the stores can pay for it. A line that costs more
 * than they can ever hold is drawn a stretch at a time instead (the drag is
 * cut back to what they pay for), or the wait would never end.
 */
function payForTrack(state: GameState, data: GameData, advice: Advice, islandId: IslandId, cost: ResourceAmounts): Advice {
  const mostStored = mostStoredOnIsland(state, data, islandId);
  const amounts = Object.entries(cost) as [ResourceKind, number][];
  if (amounts.every(([, amount]) => amount <= mostStored)) {
    return payOrSaveUp(state, data, advice, guidanceText.aLineOfTrack, islandId, cost);
  }
  const costOfAStretch: ResourceAmounts = Object.fromEntries(amounts.map(([resource, amount]) => [resource, Math.min(amount, mostStored * shareOfFullStoresForAStretch)]));
  const inStretches = { ...advice, text: `${advice.text} ${guidanceText.layItInStretches}` };
  return payOrSaveUp(state, data, inStretches, guidanceText.aLineOfTrack, islandId, costOfAStretch);
}

/**
 * A line the builders have finished that is not a loop yet: carry it on
 * from its open end, back round to where it began (the first loop) or onto
 * the railway, once the stores can pay for the way there. A closed line that cannot wake gets the reason. Null when
 * every line is awake or still being laid.
 */
export function adviceOnUnfinishedLines(state: GameState, data: GameData, islandId: IslandId): Advice | null {
  const railway = state.railways[islandId];
  if (railway === undefined) {
    return null;
  }
  const hasLiveTrack = Object.keys(railway.track).length > 0;
  for (const line of dormantLinesOf(railway.dormantTrack, railway.track).filter((each) => each.isBuilt)) {
    const [openEnd, otherEnd] = line.openEnds;
    if (openEnd === undefined) {
      const outlook = wakingOutlookOf(wakingContextOf(railway), line, [], data.railway);
      if (outlook.kind === 'cannotWake') {
        return problem('lineCannotWake', guidanceText.lineCannotWake(wakingRefusalWords(outlook.refusal)), null, null);
      }
      continue;
    }
    const best = rememberedWhileGroundStands(state, `finish ${openEnd.column},${openEnd.row}`, () =>
      hasLiveTrack ? wayBackToTheTrack(state, data, islandId, railway.track, openEnd) : wayBackRound(state, data, islandId, line.tiles.length, openEnd, otherEnd ?? line.tiles[0] ?? openEnd),
    );
    if (best !== null) {
      const { towards, backTo, plan } = best;
      const text = hasLiveTrack ? guidanceText.carryLineToTheTrack : guidanceText.carryLineBackRound;
      const finish = step('finishTheLine', text, { kind: 'drawTrack', from: openEnd, towards, backTo });
      return payForTrack(state, data, finish, islandId, plan.cost);
    }
  }
  return null;
}

/** A way to finish a line: out past `towards` and back to `backTo`, priced by `plan`. */
interface WayBack {
  readonly towards: TileCoordinate;
  readonly backTo: TileCoordinate;
  readonly plan: StretchPlan;
}

/** Places on the track tried for bringing a line back to, nearest first: each takes a route search. */
const placesBackTried = 6;

/** The first that would wake the line, nearest first; the nearest if none would. */
function* wayBackToTheTrack(state: GameState, data: GameData, islandId: IslandId, track: LoopRailway['track'], openEnd: TileCoordinate): Search<WayBack | null> {
  const routeOf = sideLoopRouterFor(state, data, islandId);
  let nearest: WayBack | null = null;
  for (const backTo of nearestTrackTiles(track, openEnd)) {
    const way = { towards: backTo, backTo, plan: routeOf({ from: openEnd, to: backTo }).plan };
    if (wouldWake(way)) {
      return way;
    }
    nearest ??= way;
    yield;
  }
  return nearest;
}

/** A first loop shorter than this has no room for two stations and a side loop: better to go the long way round. */
const roomyFirstLoopTiles = 24;
/** Far points tried for the long way round, the farthest first. */
const farPointsTried = 6;

/** Straight back to where the line began if that leaves a roomy loop, otherwise out past a far point of the loop the guidance has in mind. */
function* wayBackRound(state: GameState, data: GameData, islandId: IslandId, tilesLaid: number, openEnd: TileCoordinate, backTo: TileCoordinate): Search<WayBack> {
  const routeOf = sideLoopRouterFor(state, data, islandId);
  const wayPast = (towards: TileCoordinate, through: readonly TileCoordinate[]): WayBack => ({ towards, backTo, plan: routeOf({ from: openEnd, through, to: backTo }).plan });
  const isRoomy = (way: WayBack) => wouldWake(way) && tilesLaid + way.plan.newTiles.length >= roomyFirstLoopTiles;
  const straightBack = wayPast(backTo, []);
  if (isRoomy(straightBack)) {
    return straightBack;
  }
  const distance = (tile: TileCoordinate) => chebyshevDistanceTiles(tile, openEnd);
  const farPoints = [...(homeLoopPlanOf(state, data)?.tiles ?? [])].sort((first, second) => distance(second) - distance(first)).slice(0, farPointsTried);
  for (const farPoint of farPoints) {
    yield;
    const way = wayPast(farPoint, [farPoint]);
    if (isRoomy(way)) {
      return way;
    }
  }
  return straightBack;
}

function wouldWake(way: WayBack): boolean {
  return way.plan.outlook?.kind === 'wakes';
}

function nearestTrackTiles(track: LoopRailway['track'], tile: TileCoordinate): TileCoordinate[] {
  const distance = (other: TileCoordinate) => Math.max(Math.abs(other.column - tile.column), Math.abs(other.row - tile.row));
  return Object.values(track).map((trackTile) => trackTile.tile).sort((first, second) => distance(first) - distance(second)).slice(0, placesBackTried);
}

/**
 * Lay the drag as a road, or what to do about paying for it; null when the
 * rules would refuse it for any reason but cost.
 */
export function adviceToLayRoad(state: GameState, data: GameData, advice: Advice, drag: readonly TileCoordinate[]): Advice | null {
  const { plan } = previewRoad(state, data, drag);
  if (plan.islandId === null || !plan.refusals.every((refusal) => refusal.reason === 'cannotAfford')) {
    return null;
  }
  return payOrSaveUp(state, data, advice, guidanceText.aRoad, plan.islandId, plan.cost);
}

/** Put a station on the tile, or what to do about paying for it; null if the tile cannot take one. */
export function adviceToPlaceStation(state: GameState, data: GameData, tile: TileCoordinate, text: string): Advice | null {
  const preview = previewStation(state, data, tile);
  if (preview.refusal !== null || preview.islandId === null) {
    return null;
  }
  return payOrSaveUp(state, data, step('placeStation', text, { kind: 'placeStation', tile }), guidanceText.aStation, preview.islandId, preview.cost);
}

/** Buy the first train, set on the track near the tile; null if the rules would refuse it for any reason but cost. */
export function adviceToBuyTrain(state: GameState, data: GameData, islandId: IslandId, nearTile: TileCoordinate): Advice | null {
  const preview = previewTrainPurchase(state, data, islandId, firstTrainWagons);
  if (preview.refusal !== null && preview.refusal.reason !== 'cannotAfford') {
    return null;
  }
  const text = guidanceText.buyTrain(describeAmounts(amountsAsList(preview.cost, data), data));
  return payOrSaveUp(state, data, step('buyTrain', text, { kind: 'buyTrain', islandId, wagons: firstTrainWagons, nearTile }), guidanceText.aTrain, islandId, preview.cost);
}

/** Give the train more goods wagons; null if it has them already, or the rules would refuse. */
export function adviceToLengthenTrain(state: GameState, data: GameData, islandId: IslandId, train: LoopTrain): Advice | null {
  const goodsWagons = (wagons: readonly WagonKind[]) => wagons.filter((wagon) => wagon === 'goodsWagon').length;
  if (goodsWagons(train.wagons) >= goodsWagons(longerTrainWagons)) {
    return null;
  }
  const preview = previewTrainRefit(state, data, train.id, longerTrainWagons);
  if (preview.refusal !== null && preview.refusal.reason !== 'cannotAfford') {
    return null;
  }
  const advice = step('lengthenTrain', guidanceText.lengthenTrain, { kind: 'setTrainWagons', trainId: train.id, wagons: longerTrainWagons });
  return payOrSaveUp(state, data, advice, guidanceText.moreWagons, islandId, preview.extraCost);
}
