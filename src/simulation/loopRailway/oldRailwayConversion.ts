// Converting an old hand-drawn railway into a loop railway (pure: the old
// railway is left as it was). Track and stations convert as
// oldTrackConversion says. Trains keep their ids, wagons, loads and odometer and are set
// down near where they stood; goods bound for a station that went come off
// at the next call, as do passengers (old trains did not record where they
// were going). Whatever cannot be carried over is refunded in full and
// listed, with the goods and workers it held, for integration to hand back.

import type { ResourceAmounts } from '../../game-data';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { WorkerId } from '../entityIds';
import { addAmounts } from '../economy/resourceAmounts';
import type { Railway, RailwayStationId, Train, TrainId } from '../railway/railwayState';
import type { TrackGround } from '../railway/trackGround';
import { createEmptyLoopRailway, type LoopRailway, type LoopTrain } from './loopRailwayState';
import { convertOldTrack } from './oldTrackConversion';
import { holdingOf, markHeld } from './trackHolding';
import { networkOf } from './trackNetwork';
import { freePlacesOnNetwork } from './trainPlacement';
import { loopTrainCost, railwayHoldsTrains } from './trainPurchase';

export interface OldRailwayConversion {
  readonly railway: LoopRailway;
  readonly removedTrackTiles: readonly { readonly column: number; readonly row: number }[];
  readonly removedBranchIds: readonly string[];
  /** New track laid free to close the line and its branches. */
  readonly addedTrackTiles: readonly { readonly column: number; readonly row: number }[];
  readonly removedStationIds: readonly RailwayStationId[];
  readonly removedTrainIds: readonly TrainId[];
  /** Goods from removed stations and trains, and goods a platform had no room for. */
  readonly goodsToHandBack: ResourceAmounts;
  /** Workers aboard trains that were removed. */
  readonly workersToHandBack: readonly WorkerId[];
  /** Full refund for everything removed. */
  readonly refund: ResourceAmounts;
}

export function convertOldRailway(ground: TrackGround, old: Railway, settings: LoopRailwaySettings, tick: number): OldRailwayConversion {
  const railway = createEmptyLoopRailway(old.islandId);
  const track = convertOldTrack(ground, old, railway, settings, tick);
  const trains = convertTrains(old, railway, settings);
  if (old.firstTrainGrant !== undefined && Object.keys(railway.track).length > 0) {
    const freeTrainId = old.firstTrainGrant.freeTrainId;
    railway.firstTrainGrant = { freeTrainId: freeTrainId !== null && railway.trains[freeTrainId] !== undefined ? freeTrainId : null, grantedAtTick: old.firstTrainGrant.grantedAtTick };
  }
  return {
    railway,
    removedTrackTiles: track.removedTiles,
    removedBranchIds: track.removedBranchIds,
    addedTrackTiles: track.addedTiles,
    removedStationIds: track.removedStationIds,
    removedTrainIds: trains.removed.map((train) => train.id),
    goodsToHandBack: trains.removed.reduce((total, train) => train.cargo.reduce((sum, load) => addAmounts(sum, { [load.resource]: load.amount }), total), track.goodsToHandBack),
    workersToHandBack: trains.removed.flatMap((train) => train.passengerWorkerIds),
    refund: addAmounts(track.refund, trains.refund),
  };
}

function convertTrains(old: Railway, railway: LoopRailway, settings: LoopRailwaySettings): { removed: Train[]; refund: ResourceAmounts } {
  const network = networkOf(railway);
  const holding = holdingOf(railway, settings);
  const removed: Train[] = [];
  let refund: ResourceAmounts = {};
  for (const oldTrain of Object.values(old.trains).sort((first, second) => first.id.localeCompare(second.id))) {
    const wagonCounts = [...Object.values(railway.trains).map((train) => train.wagons.length), oldTrain.wagons.length];
    const fits = network.tiles.length > 0 && railwayHoldsTrains(railway, wagonCounts, settings);
    const [trail] = fits ? freePlacesOnNetwork(network, oldTrain.wagons.length, holding, settings, oldTrain.trail.tiles[0] ?? null) : [];
    if (trail === undefined) {
      removed.push(oldTrain);
      refund = addAmounts(refund, loopTrainCost(oldTrain.wagons, settings));
      continue;
    }
    const train: LoopTrain = {
      id: oldTrain.id,
      wagons: [...oldTrain.wagons],
      trail,
      reservedTiles: [],
      speedTilesPerSecond: 0,
      activity: { kind: 'running' },
      plan: [],
      goods: oldTrain.cargo.map((load) => ({ resource: load.resource, amount: load.amount, toStationId: railway.stations[load.destinationStationId] === undefined ? null : load.destinationStationId })),
      passengers: oldTrain.passengerWorkerIds.length === 0 ? [] : [{ toStationId: null, workerIds: [...oldTrain.passengerWorkerIds], count: oldTrain.passengerWorkerIds.length }],
      waitingSinceTick: null,
      holdReason: null,
      odometerTiles: oldTrain.odometerTiles,
      timeSpent: { movingSeconds: oldTrain.timeSpent.movingSeconds, atStationSeconds: oldTrain.timeSpent.atStationSeconds, waitingSeconds: 0, restingSeconds: 0 },
    };
    railway.trains[train.id] = train;
    markHeld(holding, train, settings);
  }
  return { removed, refund };
}
