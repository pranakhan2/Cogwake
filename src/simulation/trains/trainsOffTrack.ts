// What becomes of what a train carries when it leaves the railway or loses
// room: goods go into the island's storehouses (piled above their limit if
// need be, never lost), passengers are set down idle where the train stands.
// A train taken off is refunded in full (see railway/trainPurchase).

import type { GameData, ResourceAmounts } from '../../game-data';
import { storeOnIsland } from '../economy/islandStorage';
import { addAmounts } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { cargoCapacityOf, passengerCapacityOf } from '../railway/cargoInterface';
import { placementBehindFront } from '../railway/carPlacement';
import { describeLayout } from '../railway/railwayLayout';
import type { Railway, Train } from '../railway/railwayState';
import { trainCost } from '../railway/trainPurchase';
import { becomeIdle } from '../population/journeyProgress';
import type { WorldPosition } from '../world/worldState';
import { setDownAllPassengers } from './trainPassengers';

/** Every good the train carries, added up by kind. */
export function goodsAboard(train: Train): ResourceAmounts {
  return train.cargo.reduce<ResourceAmounts>((total, load) => addAmounts(total, { [load.resource]: load.amount }), {});
}

/** A train already removed from `railway`: its goods are stored, its passengers set down, and `refund` is paid into storage. */
export function settleTrainTakenOff(state: GameState, data: GameData, railway: Railway, train: Train, refund: ResourceAmounts): void {
  const goods = goodsAboard(train);
  train.cargo = [];
  storeOnIsland(state, data, railway.islandId, addAmounts(goods, refund));
  setDownAllPassengers(state, train, positionOf(railway, train));
}

/** Trains the railway itself took off (when no room was left after track was removed), each refunded as if removed. */
export function settleTrainsTakenOff(state: GameState, data: GameData, railway: Railway, trains: readonly Train[]): void {
  for (const train of trains) {
    settleTrainTakenOff(state, data, railway, train, trainCost(train.wagons, data.railway));
  }
}

/**
 * After a train's wagons or service change: goods beyond its cargo capacity
 * go into storage, the last to board beyond its passenger capacity are set
 * down idle.
 */
export function shedWhatNoLongerFits(state: GameState, data: GameData, railway: Railway, train: Train): void {
  let room = cargoCapacityOf(train, data.railway);
  let goods: ResourceAmounts = {};
  for (const load of train.cargo) {
    const kept = Math.min(load.amount, Math.max(room, 0));
    room -= kept;
    goods = addAmounts(goods, { [load.resource]: load.amount - kept });
    load.amount = kept;
  }
  train.cargo = train.cargo.filter((load) => load.amount > 0);
  storeOnIsland(state, data, railway.islandId, goods);
  const seats = passengerCapacityOf(train, data.railway);
  const setDown = train.passengerWorkerIds.slice(seats);
  train.passengerWorkerIds = train.passengerWorkerIds.slice(0, seats);
  const position = positionOf(railway, train);
  for (const workerId of setDown) {
    const worker = state.workers[workerId];
    if (worker !== undefined) {
      worker.position = { column: Math.round(position.column), row: Math.round(position.row) };
      becomeIdle(worker);
    }
  }
}

function positionOf(railway: Railway, train: Train): WorldPosition {
  return placementBehindFront(describeLayout(railway), train, 0).position;
}
