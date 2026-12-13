// What the Remove tool shows before one tapped thing (a building, a station,
// a train or the stretch of track through a tile) comes up: exactly what
// goes back into the island's stores, and the reason it may not come up, if
// any. Road stretches have their own preview (roads/roadStretch). Each
// removal refunds the whole cost plus whatever goods the thing held.

import type { GameData, ResourceAmounts } from '../../game-data';
import { addAmounts } from '../economy/resourceAmounts';
import type { BuildingId } from '../entityIds';
import type { GameState } from '../GameState';
import { loopTrainCost, type LoopStationId, type LoopTrainId } from '../loopRailway';
import { goodsAtStation } from '../trains/platformExchange';
import { findStation, findTrain } from '../trains/trainLookup';
import { goodsAboard } from '../trains/trainsOffTrack';
import type { TileCoordinate } from '../world/worldState';
import type { Command, Refusal } from './commandTypes';
import { demolitionRefund, findDemolitionRefusal } from './demolishBuilding';
import { previewTrackRemovalAt } from './railwayPreviews';

/** One thing the Remove tool can take away with a tap. */
export type RemovalTarget =
  | { readonly kind: 'building'; readonly buildingId: BuildingId }
  | { readonly kind: 'station'; readonly stationId: LoopStationId }
  | { readonly kind: 'train'; readonly trainId: LoopTrainId }
  /** The stretch of track through the tile, junction to junction, and whatever it would leave cut off. */
  | { readonly kind: 'track'; readonly tile: TileCoordinate };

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
      return found === null ? null : { refund: addAmounts(data.railway.track.stationCost, goodsAtStation(found.station)), refusal: null };
    }
    case 'train': {
      const found = findTrain(state, target.trainId);
      return found === null ? null : { refund: addAmounts(loopTrainCost(found.train.wagons, data.railway), goodsAboard(found.train)), refusal: null };
    }
    case 'track': {
      const removal = previewTrackRemovalAt(state, data, target.tile);
      return removal === null ? null : { refund: removal.refund, refusal: null };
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
    case 'track':
      return { kind: 'removeTrack', tile: target.tile };
  }
}
