// What the Remove tool shows before one tapped thing (a building, a station
// or a train) comes up: exactly what goes back into the island's stores, and
// the reason it may not come up, if any. Track and road stretches have their
// own previews (railway/trackStretch, roads/roadStretch). Each removal
// refunds the whole cost plus whatever goods the thing held.

import type { GameData, ResourceAmounts } from '../../game-data';
import { addAmounts } from '../economy/resourceAmounts';
import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import type { RailwayStationId, TrainId } from '../railway/railwayState';
import { trainCost } from '../railway/trainPurchase';
import { findStation, findTrain } from '../trains/trainLookup';
import { goodsAboard } from '../trains/trainsOffTrack';
import type { Command, Refusal } from './commandTypes';
import { demolitionRefund, findDemolitionRefusal } from './demolishBuilding';

/** One thing the Remove tool can take away with a tap. */
export type RemovalTarget =
  | { readonly kind: 'building'; readonly buildingId: BuildingId }
  | { readonly kind: 'station'; readonly stationId: RailwayStationId }
  | { readonly kind: 'train'; readonly trainId: TrainId };

export interface RemovalPreview {
  /** Everything that goes back into store: the whole cost and the goods held. */
  readonly refund: ResourceAmounts;
  /** Why it may not come up; null when it may. */
  readonly refusal: Refusal | null;
}

/** The preview for a target, or null once it no longer exists. */
export function previewRemoval(state: GameState, data: GameData, target: RemovalTarget): RemovalPreview | null {
  switch (target.kind) {
    case 'building': {
      const building = state.buildings[target.buildingId];
      return building === undefined ? null : { refund: demolitionRefund(data, building), refusal: findDemolitionRefusal(state, data, building) };
    }
    case 'station': {
      const found = findStation(state, target.stationId);
      return found === null ? null : { refund: addAmounts(data.railway.stationCost, found.station.storage), refusal: null };
    }
    case 'train': {
      const found = findTrain(state, target.trainId);
      return found === null ? null : { refund: addAmounts(trainCost(found.train.wagons, data.railway), goodsAboard(found.train)), refusal: null };
    }
  }
}

/** The command that takes the target away. */
export function removalCommandFor(target: RemovalTarget): Command {
  switch (target.kind) {
    case 'building':
      return { kind: 'demolishBuilding', buildingId: target.buildingId };
    case 'station':
      return { kind: 'removeStation', stationId: target.stationId };
    case 'train':
      return { kind: 'removeTrain', trainId: target.trainId };
  }
}
