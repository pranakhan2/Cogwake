// Railway and road steps the goal advice offers wherever they are needed:
// lay a circuit of track or a road, put up a station, buy or lengthen a
// train, and wait while the builders work. Each checks the step with the
// rules' own preview first, so the goal card never offers what would be
// refused, and turns a shortfall into advice about it (see payOrSaveUp).

import type { GameData, WagonKind } from '../../game-data';
import {
  planDrawnCircuit,
  previewRoad,
  previewStation,
  previewTrainPurchase,
  previewTrainRefit,
  type GameState,
  type IslandId,
  type LoopTrain,
  type TileCoordinate,
  type Works,
  type WorksKind,
} from '../../simulation';
import { roundedUpToFiveSeconds } from '../queries/construction';
import { worksReportOf } from '../queries/worksReport';
import { describeAmounts, amountsAsList } from '../queries/affordability';
import { guidanceText } from '../text';
import { payOrSaveUp, step, waiting } from './adviceBuilders';
import type { Advice, AdviceId } from './adviceTypes';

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
 * Lay the circuit drawn out in full along the tiles (the island's first loop,
 * or a side loop from track back to track), or what to do about paying for
 * it; null when the rules would refuse it for any reason but cost.
 */
export function adviceToLayCircuit(state: GameState, data: GameData, id: AdviceId, text: string, drawnTiles: readonly TileCoordinate[]): Advice | null {
  const plan = planDrawnCircuit(state, data, drawnTiles);
  if (plan.islandId === null || !plan.refusals.every((refusal) => refusal.reason === 'cannotAfford')) {
    return null;
  }
  return payOrSaveUp(state, data, step(id, text, { kind: 'layCircuit', drawnTiles }), guidanceText.aLoopOfTrack, plan.islandId, plan.cost);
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
