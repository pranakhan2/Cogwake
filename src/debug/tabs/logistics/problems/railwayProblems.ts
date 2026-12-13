// Likely problems at stations and on trains: a station nothing reaches by
// cart, a railway with no goods train, a full platform, a train standing
// idle with goods aboard, what the railway's own figures name as slowing it
// down, and breaks in the network rule (findNetworkProblems: those are bugs,
// not the player's doing).

import type { GameData } from '../../../../game-data';
import { findNetworkProblems, loopRailwayFigures, type CartView, type GameState, type LoopRailwaySlowdown, type NetworkProblem } from '../../../../simulation';
import { stationHitches } from '../../../../interface/queries/transportHitches';
import { stationLabel, stationWithId, trainLabel, trainsOf, railwaysOf } from '../../../state/transportAccess';
import type { LogisticsProblem } from './logisticsProblems';

/** Platform stock this close to the capacity counts as full (cargo amounts can be fractional). */
const fullnessTolerance = 1e-6;

const stationProblemTexts = {
  stationUnreachable: () => 'nothing reaches it by cart: no producer or storehouse within cart range, so goods neither get onto nor off its platform',
  stationWithoutTrains: () => 'no goods train runs on this railway',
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
        ? stationProblemTexts.platformFull(hitch.resources, data.railway.track.stationPlatformCapacityPerResource)
        : stationProblemTexts[hitch.kind](),
    tile: stationWithId(state, hitch.stationId)?.station.tile ?? null,
  }));
}

export function trainProblems(state: GameState, data: GameData): LogisticsProblem[] {
  const idleWithGoods = trainsOf(state).flatMap(({ railway, train }): LogisticsProblem[] => {
    const aboard = train.goods.reduce((total, load) => total + load.amount, 0);
    if (aboard <= fullnessTolerance || train.plan.length > 0) {
      return [];
    }
    return [
      {
        kind: 'trainWithNowhereToUnload',
        islandId: railway.islandId,
        subject: trainLabel(train.id),
        problem: `${aboard.toFixed(1)} goods aboard but no call planned to set them down`,
        tile: train.trail.tiles[0] ?? null,
      },
    ];
  });
  return [...idleWithGoods, ...railwaySlowdowns(state, data), ...railwayFaults(state)];
}

function slowdownText(slowdown: LoopRailwaySlowdown): string {
  switch (slowdown.kind) {
    case 'steepClimb':
      return `trains crawl uphill here ${slowdown.secondsPerMinute.toFixed(0)} s a minute`;
    case 'mergeQueue':
      return `trains queue at this merge ${slowdown.secondsPerMinute.toFixed(0)} s a minute`;
    case 'tooFewTrains':
      return `work has waited ${slowdown.longestWaitSeconds.toFixed(0)} s with every train busy: too few trains`;
    case 'unservedStation':
      return `${stationLabel(slowdown.stationId)} has had no train for ${slowdown.secondsSinceLastTrain.toFixed(0)} s with something waiting`;
  }
}

/** What the railway's own figures name as slowing it down. */
function railwaySlowdowns(state: GameState, data: GameData): LogisticsProblem[] {
  return railwaysOf(state).flatMap((railway) =>
    loopRailwayFigures(railway, data.railway, state.tick).slowdowns.map((slowdown) => ({
      kind: 'railwaySlowdown' as const,
      islandId: railway.islandId,
      subject: 'railway',
      problem: slowdownText(slowdown),
      tile: 'tile' in slowdown ? slowdown.tile : slowdown.kind === 'unservedStation' ? (stationWithId(state, slowdown.stationId)?.station.tile ?? null) : null,
    })),
  );
}

const networkFaultTexts: Record<NetworkProblem['kind'], string> = {
  exitLeadsOffTrack: 'a piece of track leads off the track',
  notALegalPiece: 'a piece of track is not straight, a curve, a diverge or a merge',
  cannotReachEverywhere: 'trains cannot reach every tile from here: the network has a dead end',
  stationOffStraightTrack: 'a station stands off plain straight track',
};

function railwayFaults(state: GameState): LogisticsProblem[] {
  return railwaysOf(state).flatMap((railway) =>
    findNetworkProblems(railway).map((fault) => ({
      kind: 'railwayFault' as const,
      islandId: railway.islandId,
      subject: 'railway',
      problem: `${networkFaultTexts[fault.kind]} (a bug in the railway rules)`,
      tile: fault.tile,
    })),
  );
}
