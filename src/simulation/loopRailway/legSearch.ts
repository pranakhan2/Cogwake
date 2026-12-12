// One leg of a circuit's route: the hand-drawn railway's own route search
// (routing/headingSearch with railway/trackRouteProblem, so the leg keeps
// every laying rule: gradient, square level crossings, straight level
// bridges, junctions only where allowed) with two additions the circuit
// router needs:
// - many goals at once (any place the track may be rejoined) stay fast,
//   because the lower bound on the cost still to pay is read from a map of
//   steps to the nearest goal over tiles track could cross, worked out once
//   per leg (so the search gives up early on places it cannot reach);
// - a goal may carry an extra cost, so the router can prefer some places to
//   rejoin over others;
// - a goal counts only when the route arrives at it, so a place that is
//   both a start and a goal (any straight piece of a side loop's track) is
//   never taken as a route of no length.

import type { RailwaySettings } from '../../game-data/railway';
import { noHeading, searchRoute, type SearchResult } from '../routing/headingSearch';
import { blockedCell, trackCell, type RouteGrid } from '../routing/routeGrid';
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
  const bendsRules = request.bendsRules ?? false;
  const stepsToGoal = stepsToNearestGoal(grid, goals, (cell) => cell !== blockedCell && (bendsRules || cell !== trackCell));
  const straightStepsToGoal = straightStepsToNearestGoal(grid, goals);
  return searchRoute({
    ...base,
    movesFrom:
      goalCosts === undefined
        ? base.movesFrom
        : (tileIndex, heading, start) =>
            base.movesFrom(tileIndex, heading, start).map((move) => {
              const extra = goalCosts.get(move.tileIndex);
              return extra === undefined ? move : { ...move, cost: move.cost + extra };
            }),
    isGoal: (tileIndex, heading) => heading !== noHeading && goals.has(tileIndex),
    // A tile no route can lead on from is not worth expanding: its bound is infinite.
    leastCostToGoal: (tileIndex) => {
      const steps = stepsToGoal[tileIndex] ?? -1;
      return steps === -1 ? Number.POSITIVE_INFINITY : steps;
    },
    distanceToGoal: (tileIndex) => Math.max(straightStepsToGoal[tileIndex] ?? 0, 0),
  });
}

const straightStepsCache = new WeakMap<TrackRouteGoals, { readonly widthTiles: number; readonly heightTiles: number; readonly steps: Int32Array }>();

/** Edge steps to the nearest goal ignoring what is in the way, for judging how close a route came; kept per goals. */
function straightStepsToNearestGoal(grid: RouteGrid, goals: TrackRouteGoals): Int32Array {
  const cached = straightStepsCache.get(goals);
  if (cached !== undefined && cached.widthTiles === grid.widthTiles && cached.heightTiles === grid.heightTiles) {
    return cached.steps;
  }
  const steps = stepsToNearestGoal(grid, goals, () => true);
  straightStepsCache.set(goals, { widthTiles: grid.widthTiles, heightTiles: grid.heightTiles, steps });
  return steps;
}

/**
 * Edge steps from every tile to the nearest goal through tiles that may be
 * crossed (-1 where none leads there): a lower bound on any route's length,
 * since every step of track costs at least one.
 */
function stepsToNearestGoal(grid: RouteGrid, goals: TrackRouteGoals, mayCross: (cell: number) => boolean): Int32Array {
  const { widthTiles, heightTiles, cells } = grid;
  const steps = new Int32Array(widthTiles * heightTiles).fill(-1);
  const queue = new Int32Array(widthTiles * heightTiles);
  let tail = 0;
  for (const goal of goals.keys()) {
    if (steps[goal] === -1) {
      steps[goal] = 0;
      queue[tail] = goal;
      tail += 1;
    }
  }
  // A tile that may not be crossed still gets its steps, without leading further:
  // a route may start there (side loops start on track) and must have a bound.
  const visit = (next: number, stepsThere: number) => {
    if (steps[next] !== -1) {
      return;
    }
    steps[next] = stepsThere;
    if (mayCross(cells[next] ?? blockedCell)) {
      queue[tail] = next;
      tail += 1;
    }
  };
  for (let head = 0; head < tail; head += 1) {
    const current = queue[head] ?? 0;
    const column = current % widthTiles;
    const stepsThere = (steps[current] ?? 0) + 1;
    if (column > 0) {
      visit(current - 1, stepsThere);
    }
    if (column < widthTiles - 1) {
      visit(current + 1, stepsThere);
    }
    if (current >= widthTiles) {
      visit(current - widthTiles, stepsThere);
    }
    if (current < widthTiles * (heightTiles - 1)) {
      visit(current + widthTiles, stepsThere);
    }
  }
  return steps;
}
