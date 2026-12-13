// Finding a train or a station by its id, whichever island's railway it is
// on. Ids are unique across the whole game (see entityIds). A train still
// on its way to the track (bought with no clear place yet) is found too.

import type { GameState } from '../GameState';
import type { LoopRailway, LoopStation, LoopStationId, LoopTrain, LoopTrainId } from '../loopRailway';

export interface FoundTrain {
  readonly railway: LoopRailway;
  readonly train: LoopTrain;
  /** True while it waits for a clear place to be set down on the track. */
  readonly isOnTheWay: boolean;
}

export interface FoundStation {
  readonly railway: LoopRailway;
  readonly station: LoopStation;
}

export function findTrain(state: GameState, trainId: LoopTrainId): FoundTrain | null {
  for (const railway of Object.values(state.railways)) {
    const train = railway.trains[trainId];
    if (train !== undefined) {
      return { railway, train, isOnTheWay: false };
    }
    const delivery = railway.trainsOnTheWay.find((candidate) => candidate.train.id === trainId);
    if (delivery !== undefined) {
      return { railway, train: delivery.train, isOnTheWay: true };
    }
  }
  return null;
}

export function findStation(state: GameState, stationId: LoopStationId): FoundStation | null {
  for (const railway of Object.values(state.railways)) {
    const station = railway.stations[stationId];
    if (station !== undefined) {
      return { railway, station };
    }
  }
  return null;
}
