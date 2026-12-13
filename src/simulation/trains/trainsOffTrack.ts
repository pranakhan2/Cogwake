// What becomes of what a train carries when it leaves the railway: goods go
// into the island's storehouses (piled above their limit if need be, never
// lost), passengers are set down idle where the train stood. A train taken
// off is refunded in full (see loopRailway/trainPurchase).

import type { GameData, ResourceAmounts } from '../../game-data';
import { storeOnIsland } from '../economy/islandStorage';
import { addAmounts } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import type { LoopRailway, LoopTrain } from '../loopRailway';
import { setDownAllPassengers } from './trainPassengers';

/** Every good the train carries, added up by kind. */
export function goodsAboard(train: LoopTrain): ResourceAmounts {
  return train.goods.reduce<ResourceAmounts>((total, load) => addAmounts(total, { [load.resource]: load.amount }), {});
}

/**
 * A train taken off `railway` (and no longer on it): its goods are stored,
 * its passengers set down by its locomotive, and `refund` is paid into storage.
 */
export function settleTrainTakenOff(state: GameState, data: GameData, railway: LoopRailway, train: LoopTrain, refund: ResourceAmounts): void {
  storeOnIsland(state, data, railway.islandId, addAmounts(goodsAboard(train), refund));
  train.goods = [];
  setDownAllPassengers(state, train, train.trail.tiles[0] ?? null);
}
