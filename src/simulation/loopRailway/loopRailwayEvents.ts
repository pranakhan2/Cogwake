// What happened on a loop railway, reported to integration (sounds, the
// interface, cargo and population systems) by the functions that change it.

import type { ResourceKind } from '../../game-data';
import type { WorkerId } from '../entityIds';
import type { TileCoordinate } from '../world/worldState';
import type { LoopStationId, LoopTrainId } from './loopRailwayState';

export type LoopRailwayEvent =
  /** Dormant track was brought round into a closed circuit and is now in service. */
  | { readonly kind: 'trackWoke'; readonly tiles: readonly TileCoordinate[]; readonly isFirstLoop: boolean }
  | { readonly kind: 'firstTrainGranted'; readonly trainId: LoopTrainId }
  | { readonly kind: 'trainDelivered'; readonly trainId: LoopTrainId }
  | { readonly kind: 'trainArrived'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId }
  | { readonly kind: 'trainDeparted'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId }
  | { readonly kind: 'goodsPickedUp'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId; readonly resource: ResourceKind; readonly amount: number }
  | { readonly kind: 'goodsDelivered'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId; readonly resource: ResourceKind; readonly amount: number }
  | { readonly kind: 'passengersBoarded'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId; readonly workerIds: readonly WorkerId[]; readonly count: number }
  | { readonly kind: 'passengersSetDown'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId; readonly workerIds: readonly WorkerId[]; readonly count: number };
