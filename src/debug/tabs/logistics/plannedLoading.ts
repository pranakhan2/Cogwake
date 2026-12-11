// What a train would load if it left a stop now, worked out by running the
// simulation's own loading rule (loadCargoAt) on a copy of the buildings and
// the line. The live world is never touched. This answers "what will the
// next train take from here, and for where" with the rule itself, not a
// re-telling of it.

import type { GameData, ResourceKind } from '../../../game-data';
import type { GameState, TrainLine, TrainTravelDirection } from '../../../simulation';
import { loadCargoAt, stopDistancesAlongRoute } from '../../state/simulationQueries';

export interface PlannedLoad {
  readonly resource: ResourceKind;
  readonly amount: number;
  readonly destinationStationId: string;
}

export interface NextDeparture {
  readonly stopIndex: number;
  readonly stationId: string;
  /** The way the train will leave that stop. */
  readonly direction: TrainTravelDirection;
}

/** Loads the train would take on at the stop, leaving in `direction`, after putting down what is bound there. */
export function plannedLoadsAt(state: GameState, data: GameData, line: TrainLine, stopIndex: number, direction: TrainTravelDirection): PlannedLoad[] {
  const stationId = line.stopStationIds[stopIndex];
  if (stationId === undefined) {
    return [];
  }
  const trialLine: TrainLine = structuredClone(line);
  // Cargo for this stop is put down on arrival; the rest stays aboard and takes up room.
  trialLine.train.cargo = trialLine.train.cargo.filter((load) => load.destinationStationId !== stationId);
  trialLine.train.travelDirection = direction;
  const aboardBefore = trialLine.train.cargo.map((load) => ({ ...load }));
  const trialState: GameState = {
    ...state,
    buildings: structuredClone(state.buildings),
    trainLines: { ...state.trainLines, [line.id]: trialLine },
  };
  loadCargoAt(trialState, data, trialLine, stopIndex);
  return trialLine.train.cargo
    .map((load) => {
      const earlier = aboardBefore.find((other) => other.resource === load.resource && other.destinationStationId === load.destinationStationId);
      return { resource: load.resource, destinationStationId: load.destinationStationId, amount: load.amount - (earlier?.amount ?? 0) };
    })
    .filter((load) => load.amount > 1e-6);
}

/**
 * The stop the train will next leave from, and which way: the stop it stands
 * at, or the one it is heading for (turning round there if it is an end).
 */
export function nextDepartureOf(state: GameState, line: TrainLine): NextDeparture | null {
  const train = line.train;
  const lastIndex = line.stopStationIds.length - 1;
  if (train.stoppedAt !== null) {
    const stopIndex = line.stopStationIds.indexOf(train.stoppedAt.stationId);
    return stopIndex < 0 ? null : { stopIndex, stationId: train.stoppedAt.stationId, direction: train.travelDirection };
  }
  const distances = stopDistancesAlongRoute(state, line);
  const heading = train.travelDirection;
  const ahead = distances
    .map((distance, index) => ({ distance, index }))
    .filter((stop) => (heading === 'towardsLastStop' ? stop.distance > train.distanceAlongRouteTiles : stop.distance < train.distanceAlongRouteTiles));
  const next = heading === 'towardsLastStop' ? ahead[0] : ahead[ahead.length - 1];
  const stopIndex = next?.index ?? (heading === 'towardsLastStop' ? lastIndex : 0);
  const stationId = line.stopStationIds[stopIndex];
  if (stationId === undefined) {
    return null;
  }
  const direction = stopIndex === lastIndex ? 'towardsFirstStop' : stopIndex === 0 ? 'towardsLastStop' : heading;
  return { stopIndex, stationId, direction };
}
