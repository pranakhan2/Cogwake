// The search behind drawing track and roads: the cheapest route over the
// tile grid from any of several starts to any goal, where a route's state is
// its tile and the edge it entered by (its heading), so turning can cost
// more than running straight. Moves may jump over tiles (a bridge over
// water, a level crossing over a road or track); the tiles jumped over are
// part of the route.
//
// It is an A* search: the problem gives a lower bound on the cost still to
// pay, so the search looks towards the goal first. If no goal can be
// reached it returns the route to the reachable tile closest to the goal,
// so the caller can offer the part that can be built. Ties are broken by
// the order moves were offered, so the same problem always gives the same
// route.

import { MinimumPriorityQueue } from '../world/minimumPriorityQueue';

/** A heading is the index in allTileEdges of the edge a route entered a tile by; a start may have none. */
export const noHeading = 4;
const headingsPerTile = 5;

export interface SearchStart {
  readonly tileIndex: number;
  readonly heading: number;
  /** A head start or handicap, e.g. for a start further from where the finger began. */
  readonly cost: number;
}

export interface SearchMove {
  readonly tileIndex: number;
  readonly heading: number;
  readonly cost: number;
  /** Tiles passed over on the way, in order (bridge deck, level crossing). */
  readonly crossed: readonly number[];
}

export interface HeadingSearchProblem {
  readonly tileCount: number;
  readonly starts: readonly SearchStart[];
  /** Moves on from a state; `start` is the start it is, if it is one, so the first step can be limited. */
  movesFrom(tileIndex: number, heading: number, start: SearchStart | null): readonly SearchMove[];
  isGoal(tileIndex: number, heading: number): boolean;
  /** A cost the route must still pay at least, from this state to a goal (0 is always safe). */
  leastCostToGoal(tileIndex: number, heading: number): number;
  /** How far the tile lies from the goal, to pick the best partial route when no goal can be reached. */
  distanceToGoal(tileIndex: number): number;
}

export interface SearchResult {
  /** Tile indices from the start to the end, jumped-over tiles included. Empty if there was no start. */
  readonly tileIndices: readonly number[];
  readonly reachedGoal: boolean;
  readonly cost: number;
}

/** Working space for a search over a map: every state's cost so far (Infinity: not reached), the state before it (-1: none), and whether it is settled. */
interface Workings {
  readonly costOf: Float64Array;
  readonly previousOf: Int32Array;
  readonly isSettled: Uint8Array;
  /** Every state reached, so that only those need clearing. */
  readonly reached: number[];
}

/**
 * Most searches reach a small part of the map, and blanking space for all of
 * it would take longer than the search. The space is kept instead, and each
 * search leaves it blank for the next.
 */
let blankWorkings: Workings | null = null;

function workingsFor(stateCount: number): Workings {
  if (blankWorkings !== null && blankWorkings.costOf.length === stateCount) {
    return blankWorkings;
  }
  return { costOf: new Float64Array(stateCount).fill(Number.POSITIVE_INFINITY), previousOf: new Int32Array(stateCount).fill(-1), isSettled: new Uint8Array(stateCount), reached: [] };
}

function blanked(workings: Workings): Workings {
  for (const state of workings.reached) {
    workings.costOf[state] = Number.POSITIVE_INFINITY;
    workings.previousOf[state] = -1;
    workings.isSettled[state] = 0;
  }
  workings.reached.length = 0;
  return workings;
}

export function searchRoute(problem: HeadingSearchProblem): SearchResult {
  const workings = workingsFor(problem.tileCount * headingsPerTile);
  // Taken out of store while in use: a search that throws leaves none half used behind.
  blankWorkings = null;
  const result = searchWithin(problem, workings);
  blankWorkings = blanked(workings);
  return result;
}

function searchWithin(problem: HeadingSearchProblem, { costOf, previousOf, isSettled, reached }: Workings): SearchResult {
  const crossedOf = new Map<number, readonly number[]>();
  const startOf = new Map<number, SearchStart>();
  const queue = new MinimumPriorityQueue<number>();
  for (const start of problem.starts) {
    const state = start.tileIndex * headingsPerTile + start.heading;
    if (start.cost < valueAt(costOf, state)) {
      costOf[state] = start.cost;
      reached.push(state);
      startOf.set(state, start);
      queue.add(state, start.cost + problem.leastCostToGoal(start.tileIndex, start.heading));
    }
  }
  let closest = { state: -1, distance: Number.POSITIVE_INFINITY, cost: Number.POSITIVE_INFINITY };
  for (let state = queue.takeSmallest(); state !== undefined; state = queue.takeSmallest()) {
    if (isSettled[state] === 1) {
      continue;
    }
    isSettled[state] = 1;
    const tileIndex = Math.floor(state / headingsPerTile);
    const heading = state % headingsPerTile;
    const costHere = valueAt(costOf, state);
    if (problem.isGoal(tileIndex, heading)) {
      return { tileIndices: routeTo(state, previousOf, crossedOf), reachedGoal: true, cost: costHere };
    }
    const distance = problem.distanceToGoal(tileIndex);
    if (distance < closest.distance || (distance === closest.distance && costHere < closest.cost)) {
      closest = { state, distance, cost: costHere };
    }
    for (const move of problem.movesFrom(tileIndex, heading, startOf.get(state) ?? null)) {
      const next = move.tileIndex * headingsPerTile + move.heading;
      const cost = costHere + move.cost;
      if (isSettled[next] === 0 && cost < valueAt(costOf, next)) {
        reached.push(next);
        costOf[next] = cost;
        previousOf[next] = state;
        startOf.delete(next);
        if (move.crossed.length > 0) {
          crossedOf.set(next, move.crossed);
        } else {
          crossedOf.delete(next);
        }
        queue.add(next, cost + problem.leastCostToGoal(move.tileIndex, move.heading));
      }
    }
  }
  return closest.state < 0
    ? { tileIndices: [], reachedGoal: false, cost: 0 }
    : { tileIndices: routeTo(closest.state, previousOf, crossedOf), reachedGoal: false, cost: closest.cost };
}

function routeTo(endState: number, previousOf: Int32Array, crossedOf: ReadonlyMap<number, readonly number[]>): number[] {
  const backwards: number[] = [];
  for (let state = endState; state >= 0; state = previousOf[state] ?? -1) {
    backwards.push(Math.floor(state / headingsPerTile));
    const crossed = crossedOf.get(state);
    if (crossed !== undefined) {
      backwards.push(...[...crossed].reverse());
    }
  }
  return backwards.reverse();
}

function valueAt(costs: Float64Array, state: number): number {
  return costs[state] ?? Number.POSITIVE_INFINITY;
}
