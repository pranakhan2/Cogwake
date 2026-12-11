// Finding a train or a station by its id, whichever island's railway it is
// on. Ids are unique across the whole game (see entityIds).

import type { GameState } from '../GameState';
import type { Railway, RailwayStation, RailwayStationId, Train, TrainId } from '../railway/railwayState';

export interface FoundTrain {
  readonly railway: Railway;
  readonly train: Train;
}

export interface FoundStation {
  readonly railway: Railway;
  readonly station: RailwayStation;
}

export function findTrain(state: GameState, trainId: TrainId): FoundTrain | null {
  for (const railway of Object.values(state.railways)) {
    const train = railway.trains[trainId];
    if (train !== undefined) {
      return { railway, train };
    }
  }
  return null;
}

export function findStation(state: GameState, stationId: RailwayStationId): FoundStation | null {
  for (const railway of Object.values(state.railways)) {
    const station = railway.stations[stationId];
    if (station !== undefined) {
      return { railway, station };
    }
  }
  return null;
}
