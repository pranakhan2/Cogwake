// One leg of a circuit's route: the hand-drawn railway's own route search
// (routing/headingSearch with railway/trackRouteProblem, so the leg keeps
// every laying rule: gradient, square level crossings, straight level
// bridges, junctions only where allowed) with two additions the circuit
// router needs:
// - many goals at once (any place the track may be rejoined) stay fast,
//   because the lower bound on the cost still to pay is read from a map of
//   steps to the nearest goal over tiles track could cross, spread out from
//   the goals as far as each leg asks (so the search gives up early on
//   places it cannot reach);
// - a goal may carry an extra cost, so the router can prefer some places to
//   rejoin over others; the bound counts it too, so with many goals the
//   search heads for the ones worth arriving at;
// - a goal counts only when the route arrives at it, so a place that is
//   both a start and a goal (any straight piece of a side loop's track) is
//   never taken as a route of no length.

import type { RailwaySettings } from '../../game-data/railway';
import { noHeading, searchRoute, type SearchResult } from '../routing/headingSearch';
import { blockedCell, tileOfIndexIn, trackCell, type RouteGrid } from '../routing/routeGrid';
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
  const straightStepsToGoal = straightStepsToNearestGoal(grid.widthTiles, goals);
  const leadsOn = (move: { readonly tileIndex: number }) => Number.isFinite(costToGoal(move.tileIndex));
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
    leastCostToGoal: (tileIndex) => costToGoal(tileIndex) * boundWeight,
    distanceToGoal: straightStepsToGoal,
  });
}

/**
 * For any tile, the least of steps to a goal plus that goal's extra cost,
 * through tiles that may be crossed (Infinity where none leads to a goal): a
 * lower bound on what any route still pays, since every step of track costs
 * at least one. Goals are taken cheapest first and steps cost one each, so a
 * plain queue keeps the tiles in order, and the costs spread out from the
 * goals only as far as the tiles asked about: most legs are short, and the
 * map is large.
 */
function costToNearestGoal(grid: RouteGrid, goals: TrackRouteGoals, goalCosts: ReadonlyMap<number, number> | undefined, mayCross: (cell: number) => boolean): (tile: number) => number {
  const { widthTiles, heightTiles, cells } = grid;
  const tileCount = widthTiles * heightTiles;
  const cost = new Float64Array(tileCount).fill(Number.POSITIVE_INFINITY);
  const seeds = [...goals.keys()].map((tile) => ({ tile, cost: goalCosts?.get(tile) ?? 0 })).sort((first, second) => first.cost - second.cost || first.tile - second.tile);
  seeds.forEach((seed) => (cost[seed.tile] = seed.cost));
  // Each tile is queued at most once: tiles are taken in order of cost, so the first cost to reach one is its least.
  const queue = new Int32Array(tileCount);
  let head = 0;
  let tail = 0;
  let nextSeed = 0;
  let lastTaken = Number.NEGATIVE_INFINITY;
  const spreadFrom = (tile: number, costHere: number) => {
    const costThere = costHere + 1;
    const reach = (next: number) => {
      if (costThere < (cost[next] ?? 0)) {
        cost[next] = costThere;
        queue[tail] = next;
        tail += 1;
      }
    };
    const column = tile % widthTiles;
    if (column > 0) {
      reach(tile - 1);
    }
    if (column < widthTiles - 1) {
      reach(tile + 1);
    }
    if (tile >= widthTiles) {
      reach(tile - widthTiles);
    }
    if (tile < tileCount - widthTiles) {
      reach(tile + widthTiles);
    }
  };
  const takeNext = () => {
    const seed = seeds[nextSeed];
    const queued = queue[head] ?? 0;
    const queuedCost = head < tail ? (cost[queued] ?? 0) : Number.POSITIVE_INFINITY;
    if (seed !== undefined && seed.cost <= queuedCost) {
      nextSeed += 1;
      lastTaken = seed.cost;
      // A goal that another goal reaches for less than its own extra cost is only passed through, below.
      if (seed.cost === cost[seed.tile]) {
        spreadFrom(seed.tile, seed.cost);
      }
      return;
    }
    head += 1;
    lastTaken = queuedCost;
    // A tile that may not be crossed still gets its cost, without leading further:
    // a route may start there (side loops start on track) and must have a bound.
    if (mayCross(cells[queued] ?? blockedCell)) {
      spreadFrom(queued, queuedCost);
    }
  };
  /** Whatever is taken later costs a tile at least one more than the last taken did. */
  const isSettled = (tile: number) => (cost[tile] ?? Number.POSITIVE_INFINITY) <= lastTaken + 1;
  return (tile) => {
    while (!isSettled(tile) && (head < tail || nextSeed < seeds.length)) {
      takeNext();
    }
    return cost[tile] ?? Number.POSITIVE_INFINITY;
  };
}

/** Edge steps to the nearest goal ignoring what is in the way, for judging how close a route came (0 with no goals). */
function straightStepsToNearestGoal(widthTiles: number, goals: TrackRouteGoals): (tile: number) => number {
  const goalTiles = [...goals.keys()].map((goal) => tileOfIndexIn(widthTiles, goal));
  return (tile) => {
    const column = tile % widthTiles;
    const row = Math.floor(tile / widthTiles);
    let fewest = Number.POSITIVE_INFINITY;
    for (const goal of goalTiles) {
      fewest = Math.min(fewest, Math.abs(goal.column - column) + Math.abs(goal.row - row));
    }
    return goalTiles.length === 0 ? 0 : fewest;
  };
}
