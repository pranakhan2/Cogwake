// Advice for a producer beyond every hub's cart round whose goods still come
// in, slowly, by long haul from the nearest storehouse (see the simulation's
// longHaul rule). Nothing is stuck, so nothing is knocked down: the advice
// says the goods are coming, and which way to speed them up the stores can
// pay for right now. A road the stores can pay for is offered as a tap; a
// depot nearer or a first train are named when affordable, never pushed
// as a step that would spend the very goods the long haul is bringing.

import type { GameData } from '../../game-data';
import {
  findConstructionPayer,
  isBuildingUnlocked,
  previewRoad,
  previewTrainPurchase,
  suggestRoadFor,
  type Building,
  type GameState,
  type HubInReach,
  type TileCoordinate,
} from '../../simulation';
import { buildingName, placeName } from '../queries/names';
import { guidanceText } from '../text';
import { problem, waiting } from './adviceTones';
import type { Advice } from './adviceTypes';
import { isRoadKeepingClear, roadGroundKeepingClear } from './keptClear';
import { firstTrainWagons } from './railwaySteps';
// The two files call each other: producer advice turns to this one for a long-hauled producer.
import { producedWords } from './producerAdvice';

/** What to say about a long-hauled producer: a road to tap if the stores can pay for one, else that the goods are coming. */
export function adviceForLongHaul(state: GameState, data: GameData, producer: Building, hauler: HubInReach): Advice {
  const name = buildingName(state, data, producer.id);
  const goods = producedWords(data, producer);
  const hubName = placeName(state, data, hauler.hub.id);
  const road = affordableRoadFor(state, data, producer);
  if (road !== null) {
    return problem('goodsComeByLongHaul', guidanceText.roadSpeedsLongHaul(name, goods, hubName), { kind: 'layRoad', drawnTiles: road }, producer.id);
  }
  return waiting('goodsComeByLongHaul', guidanceText.longHaulGoods(name, goods, hubName, affordableSpeedUps(state, data, producer)), producer.id);
}

/** The suggested road that would bring the producer into a cart round, if the stores can pay for all of it now. */
function affordableRoadFor(state: GameState, data: GameData, producer: Building): readonly TileCoordinate[] | null {
  const suggestion = suggestRoadFor(state, data, producer.id, roadGroundKeepingClear(state, data));
  if (suggestion === null || !suggestion.bringsIntoRange || !isRoadKeepingClear(state, data, suggestion.routeTiles)) {
    return null;
  }
  const { plan } = previewRoad(state, data, suggestion.routeTiles);
  return plan.islandId !== null && plan.refusals.length === 0 ? suggestion.routeTiles : null;
}

/** The speed-ups other than a road the stores can pay for now: a depot nearer, or the island's first train. */
function affordableSpeedUps(state: GameState, data: GameData, producer: Building): string[] {
  const options: string[] = [];
  if (isBuildingUnlocked(state, data, 'depot') && findConstructionPayer(state, data, 'depot', producer.islandId).canPay) {
    options.push(guidanceText.aDepotNearer);
  }
  const hasTrain = Object.keys(state.railways[producer.islandId]?.trains ?? {}).length > 0;
  if (!hasTrain && previewTrainPurchase(state, data, producer.islandId, firstTrainWagons).refusal === null) {
    options.push(guidanceText.aFirstTrain);
  }
  return options;
}
