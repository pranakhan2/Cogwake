// What a train will pick up at the next station it calls at, read from the
// plan the railway's own dispatcher gave it (LoopTrain.plan): the debug
// window shows the rules' decision, not a re-telling of them.

import type { ResourceKind } from '../../../game-data';
import type { LoopRailway, LoopStationId, LoopTrain } from '../../../simulation';

export interface PlannedLoad {
  /** The goods, or 'passengers'. */
  readonly resource: ResourceKind | 'passengers';
  readonly amount: number;
  readonly destinationStationId: LoopStationId;
}

export interface NextCall {
  readonly stationId: LoopStationId;
  /** True if the train is standing there now. */
  readonly isStandingThere: boolean;
  readonly loads: readonly PlannedLoad[];
}

/** The station the train calls at next and what it will pick up there; null if it has no call planned. */
export function nextCallOf(railway: LoopRailway, train: LoopTrain): NextCall | null {
  const [call] = train.plan;
  if (call === undefined || railway.stations[call.stationId] === undefined) {
    return null;
  }
  const isStandingThere = train.activity.kind === 'atStation' && train.activity.stationId === call.stationId;
  const loads = call.pickUps.map((load): PlannedLoad => ({ resource: load.resource ?? 'passengers', amount: load.amount, destinationStationId: load.toStationId }));
  return { stationId: call.stationId, isStandingThere, loads };
}
