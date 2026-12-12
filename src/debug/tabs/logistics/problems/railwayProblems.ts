// Likely problems at stations and on trains: a station nothing reaches by
// cart, one no train calls at, a full platform, a train whose goods have
// nowhere to go or that calls nowhere, and faults the railway's own
// integrity check finds (which are bugs, not the player's doing).

import type { GameData } from '../../../../game-data';
import type { CartView, GameState, Railway, RailwayProblem, Train } from '../../../../simulation';
import { findRailwayProblems } from '../../../../simulation';
import { stationHitches } from '../../../../interface/queries/transportHitches';
import { mayUnloadAt, stationsAhead, trainCallsAt } from '../../../state/simulationQueries';
import { stationLabel, stationWithId, trainLabel, trainsOf } from '../../../state/transportAccess';
import type { LogisticsProblem } from './logisticsProblems';

/** Platform stock this close to the capacity counts as full (cargo amounts can be fractional). */
const fullnessTolerance = 1e-6;

const stationProblemTexts = {
  stationUnreachable: () => 'nothing reaches it by cart: no producer or storehouse within cart range, so goods neither get onto nor off its platform',
  stationWithoutTrains: () => 'no train calls here',
  platformFull: (resources: readonly string[], capacity: number) => `platform full of ${resources.join(', ')} (${capacity} each): trains cannot unload more here`,
};

/** The station hitches the interface finds (see transportHitches, shared with the goal card), worded for a tester. */
export function stationProblems(state: GameState, data: GameData, view: CartView): LogisticsProblem[] {
  return stationHitches(state, data, view).map((hitch) => ({
    kind: hitch.kind,
    islandId: hitch.islandId,
    subject: stationLabel(hitch.stationId),
    problem:
      hitch.kind === 'platformFull'
        ? stationProblemTexts.platformFull(hitch.resources, data.railway.stationPlatformCapacityPerResource)
        : stationProblemTexts[hitch.kind](),
    tile: stationWithId(state, hitch.stationId)?.station.tile ?? null,
  }));
}

export function trainProblems(state: GameState, data: GameData): LogisticsProblem[] {
  return trainsOf(state).flatMap(({ railway, train }) => {
    const problem = (kind: LogisticsProblem['kind'], text: string): LogisticsProblem => ({
      kind,
      islandId: railway.islandId,
      subject: trainLabel(train.id),
      problem: text,
      tile: train.trail.tiles[0] ?? null,
    });
    const problems = undeliverableCargo(railway, train, data).map((text) => problem('trainWithNowhereToUnload', text));
    if (Object.keys(railway.stations).length > 0 && stationsAhead(railway, train.id, data.railway).length === 0) {
      problems.push(problem('trainCallsNowhere', 'calls at no station on its way round'));
    }
    return problems;
  }).concat(railwayFaults(state, data));
}

/** Goods aboard that cannot come off where they are bound: the platform there is full, the train no longer calls, or it was told to keep them aboard. */
function undeliverableCargo(railway: Railway, train: Train, data: GameData): string[] {
  return train.cargo.flatMap((load) => {
    const destination = railway.stations[load.destinationStationId];
    if (destination === undefined) {
      // Goods for a removed station come off at the next call, wherever it is.
      return [];
    }
    const aboard = `${load.amount.toFixed(1)} ${load.resource} aboard for ${stationLabel(destination.id)}`;
    if (!trainCallsAt(railway, train, destination.id)) {
      return [`${aboard}, where it no longer calls`];
    }
    if (!mayUnloadAt(train, destination.id, load.resource)) {
      return [`${aboard}, but told to leave ${load.resource} aboard there`];
    }
    const room = data.railway.stationPlatformCapacityPerResource - (destination.storage[load.resource] ?? 0);
    return room <= fullnessTolerance ? [`${aboard}, whose platform has no room for ${load.resource}`] : [];
  });
}

const railwayFaultTexts: Record<RailwayProblem['kind'], string> = {
  trainOffTrack: 'a train stands off the track',
  trainsTouch: 'two trains touch',
  branchShared: 'more than one train is on or bound for one branch',
  onBranchWithoutTrip: 'a train is out on a branch without a branch trip',
};

function railwayFaults(state: GameState, data: GameData): LogisticsProblem[] {
  return Object.values(state.railways ?? {}).flatMap((railway) =>
    findRailwayProblems(railway, data.railway).map((fault) => ({
      kind: 'railwayFault' as const,
      islandId: railway.islandId,
      subject: 'trainId' in fault ? trainLabel(fault.trainId) : 'railway',
      problem: `${railwayFaultTexts[fault.kind]} (a bug in the railway rules)`,
      tile: null,
    })),
  );
}
