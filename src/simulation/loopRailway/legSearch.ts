// One leg of a circuit's route: the hand-drawn railway's own route search
// (routing/headingSearch with railway/trackRouteProblem, so the leg keeps
// every laying rule: gradient, square level crossings, straight level
// bridges, junctions only where allowed) with two additions the circuit
// router needs:
// - many goals at once (any place the track may be rejoined) stay fast,
//   because the lower bound on the cost still to pay is read from a map of
//   straight-line steps to the nearest goal, worked out once per leg;
// - a goal may carry an extra cost, so the router can prefer some places to
//   rejoin over others;
// - a goal counts only when the route arrives at it, so a place that is
//   both a start and a goal (any straight piece of a side loop's track) is
//   never taken as a route of no length.

import type { RailwaySettings } from '../../game-data/railway';
import { noHeading, searchRoute, type SearchResult } from '../routing/headingSearch';
import { neighbourIndex, type RouteGrid } from '../routing/routeGrid';
import { trackRouteProblem, type TrackRouteGoals, type TrackRouteStart } from '../railway/trackRouteProblem';

export interface LegRequest {
  readonly grid: RouteGrid;
  readonly starts: readonly TrackRouteStart[];
  readonly goals: TrackRouteGoals;
  /** Extra cost of ending on a goal, in tiles of route; none if left out. */
  readonly goalCosts?: ReadonlyMap<number, number> | undefined;
  /** Following the finger (routing/fingerPull), or null. */
  readonly pull: Float32Array | null;
  readonly settings: RailwaySettings;
  /** Search with the laying rules bent, to find what truly blocks a leg (routing/firstRuleBroken). */
  readonly bendsRules?: boolean;
}

export function searchLeg(request: LegRequest): SearchResult {
  const { grid, starts, goals, goalCosts, pull, settings } = request;
  const base = trackRouteProblem(grid, starts, goals, pull, settings, request.bendsRules ?? false);
  const stepsToGoal = stepsToNearestGoal(grid, goals);
  return searchRoute({
    ...base,
    movesFrom: (tileIndex, heading, start) =>
      base.movesFrom(tileIndex, heading, start).map((move) => {
        const extra = goalCosts?.get(move.tileIndex);
        return extra === undefined ? move : { ...move, cost: move.cost + extra };
      }),
    isGoal: (tileIndex, heading) => heading !== noHeading && goals.has(tileIndex),
    leastCostToGoal: (tileIndex) => Math.max(stepsToGoal[tileIndex] ?? 0, 0),
    distanceToGoal: (tileIndex) => Math.max(stepsToGoal[tileIndex] ?? 0, 0),
  });
}

/** Edge steps from every tile to the nearest goal, ignoring what is in the way: a lower bound on any route's length. */
function stepsToNearestGoal(grid: RouteGrid, goals: TrackRouteGoals): Int32Array {
  const tileCount = grid.widthTiles * grid.heightTiles;
  const steps = new Int32Array(tileCount).fill(-1);
  const queue: number[] = [];
  for (const goal of goals.keys()) {
    if (steps[goal] === -1) {
      steps[goal] = 0;
      queue.push(goal);
    }
  }
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head] ?? 0;
    for (let heading = 0; heading < 4; heading += 1) {
      const next = neighbourIndex(grid.widthTiles, grid.heightTiles, current, heading);
      if (next !== null && steps[next] === -1) {
        steps[next] = (steps[current] ?? 0) + 1;
        queue.push(next);
      }
    }
  }
  return steps;
}
