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
//   rejoin over others; the bound counts it too, so with many goals the
//   search heads for the ones worth arriving at;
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
  /** Only a route reaching a goal is any use (a way back): tiles no route leads on from are never entered. */
  readonly onlyToGoal?: boolean;
}

/**
 * The bound is leaned on a little harder than a strict lower bound, so the
 * search heads for the goal instead of fanning out round the finger's line:
 * a preview must answer within a frame, and a leg comes out at most this
 * share dearer than the cheapest.
 */
const boundWeight = 1.25;

export function searchLeg(request: LegRequest): SearchResult {
  const { grid, starts, goals, goalCosts, pull, settings } = request;
  const base = trackRouteProblem(grid, starts, goals, pull, settings, request.bendsRules ?? false);
  const bendsRules = request.bendsRules ?? false;
  const costToGoal = costToNearestGoal(grid, goals, goalCosts, (cell) => cell !== blockedCell && (bendsRules || cell !== trackCell));
  const straightStepsToGoal = straightStepsToNearestGoal(grid, goals);
  const leadsOn = (move: { readonly tileIndex: number }) => Number.isFinite(costToGoal[move.tileIndex] ?? Number.POSITIVE_INFINITY);
  const withGoalCosts: typeof base.movesFrom =
    goalCosts === undefined
      ? base.movesFrom
      : (tileIndex, heading, start) =>
          base.movesFrom(tileIndex, heading, start).map((move) => {
            const extra = goalCosts.get(move.tileIndex);
            return extra === undefined ? move : { ...move, cost: move.cost + extra };
          });
  return searchRoute({
    ...base,
    starts: request.onlyToGoal === true ? base.starts.filter(leadsOn) : base.starts,
    movesFrom: request.onlyToGoal === true ? (tileIndex, heading, start) => withGoalCosts(tileIndex, heading, start).filter(leadsOn) : withGoalCosts,
    isGoal: (tileIndex, heading) => heading !== noHeading && goals.has(tileIndex),
    // A tile no route can lead on from is not worth expanding: its bound is infinite.
    leastCostToGoal: (tileIndex) => (costToGoal[tileIndex] ?? Number.POSITIVE_INFINITY) * boundWeight,
    distanceToGoal: (tileIndex) => Math.max(straightStepsToGoal[tileIndex] ?? 0, 0),
  });
}

/**
 * From every tile, the least of steps to a goal plus that goal's extra cost,
 * through tiles that may be crossed (Infinity where none leads to a goal): a
 * lower bound on what any route still pays, since every step of track costs
 * at least one. Goals are taken cheapest first and steps cost one each, so a
 * plain queue keeps the tiles in order.
 */
function costToNearestGoal(grid: RouteGrid, goals: TrackRouteGoals, goalCosts: ReadonlyMap<number, number> | undefined, mayCross: (cell: number) => boolean): Float64Array {
  const { widthTiles, heightTiles, cells } = grid;
  const tileCount = widthTiles * heightTiles;
  const cost = new Float64Array(tileCount).fill(Number.POSITIVE_INFINITY);
  const seeds = [...goals.keys()].map((tile) => ({ tile, cost: goalCosts?.get(tile) ?? 0 })).sort((first, second) => first.cost - second.cost || first.tile - second.tile);
  const queuedTiles: number[] = [];
  const queuedCosts: number[] = [];
  let head = 0;
  let nextSeed = 0;
  const reach = (tile: number, costThere: number) => {
    if (costThere < (cost[tile] ?? 0)) {
      queuedTiles.push(tile);
      queuedCosts.push(costThere);
    }
  };
  while (head < queuedTiles.length || nextSeed < seeds.length) {
    const seed = seeds[nextSeed];
    const takeSeed = seed !== undefined && (head >= queuedTiles.length || seed.cost <= (queuedCosts[head] ?? 0));
    const current = takeSeed ? seed.tile : (queuedTiles[head] ?? 0);
    const costHere = takeSeed ? seed.cost : (queuedCosts[head] ?? 0);
    if (takeSeed) {
      nextSeed += 1;
    } else {
      head += 1;
    }
    // A tile that may not be crossed still gets its cost, without leading further:
    // a route may start there (side loops start on track) and must have a bound.
    if (costHere >= (cost[current] ?? 0)) {
      continue;
    }
    cost[current] = costHere;
    if (!takeSeed && !mayCross(cells[current] ?? blockedCell)) {
      continue;
    }
    const column = current % widthTiles;
    if (column > 0) {
      reach(current - 1, costHere + 1);
    }
    if (column < widthTiles - 1) {
      reach(current + 1, costHere + 1);
    }
    if (current >= widthTiles) {
      reach(current - widthTiles, costHere + 1);
    }
    if (current < tileCount - widthTiles) {
      reach(current + widthTiles, costHere + 1);
    }
  }
  return cost;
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
