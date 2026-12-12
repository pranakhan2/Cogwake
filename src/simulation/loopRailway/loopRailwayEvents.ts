// What happened on a loop railway, reported to integration (sounds, the
// interface, cargo and population systems) by the functions that change it.

import type { ResourceKind } from '../../game-data';
import type { WorkerId } from '../entityIds';
import type { CircuitWorksId, LoopStationId, LoopTrainId } from './loopRailwayState';

export type LoopRailwayEvent =
  | { readonly kind: 'circuitCompleted'; readonly circuitId: CircuitWorksId; readonly isFirstLoop: boolean }
  | { readonly kind: 'firstTrainGranted'; readonly trainId: LoopTrainId }
  | { readonly kind: 'trainDelivered'; readonly trainId: LoopTrainId }
  | { readonly kind: 'trainArrived'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId }
  | { readonly kind: 'trainDeparted'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId }
  | { readonly kind: 'goodsPickedUp'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId; readonly resource: ResourceKind; readonly amount: number }
  | { readonly kind: 'goodsDelivered'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId; readonly resource: ResourceKind; readonly amount: number }
  | { readonly kind: 'passengersBoarded'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId; readonly workerIds: readonly WorkerId[]; readonly count: number }
  | { readonly kind: 'passengersSetDown'; readonly trainId: LoopTrainId; readonly stationId: LoopStationId; readonly workerIds: readonly WorkerId[]; readonly count: number };
