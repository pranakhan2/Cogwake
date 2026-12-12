// The rules of laying track, as moves for the route search (see
// routing/headingSearch): from a tile, new track may step onto free land
// within a level's climb, cross a road straight over and at right angles
// (a level crossing, with free land beyond), or bridge water in a straight,
// level span no longer than the longest bridge, onto free land of the same
// height. It never enters existing track except to join it at a goal (closing
// the loop). Each move costs its length plus penalties for bends, slopes,
// bridges and crossings, and for straying from the finger's line.
//
// With `bendsRules`, the search may also climb too steeply, bridge too far or
// out of level, and run over other track, each at a cost greater than any
// detour (see routing/firstRuleBroken), to find what truly blocks a route.

import type { RailwaySettings } from '../../game-data/railway';
import { noHeading, type HeadingSearchProblem, type SearchMove, type SearchStart } from '../routing/headingSearch';
import { ruleBreakPenaltyTiles } from '../routing/firstRuleBroken';
import { freeCell, neighbourIndex, reverseHeading, roadAlongColumn, roadAlongRow, roadCell, runsAlongRow, trackCell, waterCell } from '../routing/routeGrid';
import { type TrackRouteGrid } from './trackRouteGrid';

/** A start of a route, with the first steps the railway allows from it (null: any). */
export interface TrackRouteStart extends SearchStart {
  readonly firstHeadings: readonly number[] | null;
}

/** Goal tiles, with the headings a route may arrive by (null: any). */
export type TrackRouteGoals = ReadonlyMap<number, readonly number[] | null>;

const headings = [0, 1, 2, 3];

export function trackRouteProblem(
  grid: TrackRouteGrid,
  starts: readonly TrackRouteStart[],
  goals: TrackRouteGoals,
  pull: Float32Array | null,
  settings: RailwaySettings,
  bendsRules = false,
): HeadingSearchProblem {
  const { widthTiles, heightTiles, cells, levels, roadRuns } = grid;
  const weights = settings.routeDrawing;
  const pullAt = (index: number) => pull?.[index] ?? 0;
  const climbs = (from: number, to: number) => Math.abs((levels[from] ?? 0) - (levels[to] ?? 0));
  const goalTiles = [...goals.keys()].map((index) => ({ column: index % widthTiles, row: Math.floor(index / widthTiles) }));
  const isFreeLand = (index: number) => cells[index] === freeCell;
  const mayArriveAt = (index: number, heading: number) => {
    const allowed = goals.get(index);
    return cells[index] === trackCell && allowed !== undefined && (allowed === null || allowed.includes(heading));
  };

  const stepCost = (from: number, to: number, bends: boolean) =>
    1 + (climbs(from, to) === 1 ? weights.slopePenaltyTiles : 0) + (bends ? weights.bendPenaltyTiles : 0) + pullAt(to);

  const moveAcross = (from: number, heading: number, bends: boolean): SearchMove | null => {
    const next = neighbourIndex(widthTiles, heightTiles, from, heading);
    if (next === null) {
      return null;
    }
    const cell = cells[next];
    const isTooSteep = climbs(from, next) > settings.largestClimbBetweenTrackTilesLevels;
    if ((cell === freeCell || mayArriveAt(next, heading)) && (!isTooSteep || bendsRules)) {
      return { tileIndex: next, heading, cost: stepCost(from, next, bends) + (isTooSteep ? ruleBreakPenaltyTiles : 0), crossed: [] };
    }
    if (cell === trackCell && bendsRules) {
      return { tileIndex: next, heading, cost: stepCost(from, next, bends) + ruleBreakPenaltyTiles, crossed: [] };
    }
    if (cell === roadCell) {
      return levelCrossing(from, next, heading, bends);
    }
    return cell === waterCell ? bridge(from, next, heading, bends) : null;
  };

  const levelCrossing = (from: number, road: number, heading: number, bends: boolean): SearchMove | null => {
    const isSquare = roadRuns[road] === (runsAlongRow(heading) ? roadAlongColumn : roadAlongRow);
    const beyond = neighbourIndex(widthTiles, heightTiles, road, heading);
    const climbLimit = settings.largestClimbBetweenTrackTilesLevels;
    if (!isSquare || beyond === null || !isFreeLand(beyond) || climbs(from, road) > climbLimit || climbs(road, beyond) > climbLimit) {
      return null;
    }
    const cost = stepCost(from, road, bends) + stepCost(road, beyond, false) + weights.levelCrossingPenaltyTiles;
    return { tileIndex: beyond, heading, cost, crossed: [road] };
  };

  const bridge = (from: number, firstWater: number, heading: number, bends: boolean): SearchMove | null => {
    const water: number[] = [];
    let tile: number | null = firstWater;
    while (tile !== null && cells[tile] === waterCell) {
      water.push(tile);
      if (water.length > settings.longestBridgeSpanTiles && !bendsRules) {
        return null;
      }
      tile = neighbourIndex(widthTiles, heightTiles, tile, heading);
    }
    if (tile === null || !isFreeLand(tile)) {
      return null;
    }
    const breaksRule = water.length > settings.longestBridgeSpanTiles || climbs(from, tile) !== 0;
    if (breaksRule && !bendsRules) {
      return null;
    }
    const deckCost = water.reduce((total, index) => total + 1 + weights.bridgeTilePenaltyTiles + pullAt(index), 0);
    const cost = deckCost + 1 + pullAt(tile) + (bends ? weights.bendPenaltyTiles : 0) + (breaksRule ? ruleBreakPenaltyTiles : 0);
    return { tileIndex: tile, heading, cost, crossed: water };
  };

  return {
    tileCount: cells.length,
    starts,
    movesFrom: (tileIndex, heading, start) => {
      const allowed = (start as TrackRouteStart | null)?.firstHeadings ?? null;
      const moves: SearchMove[] = [];
      for (const next of allowed ?? headings) {
        if (heading !== noHeading && next === reverseHeading(heading)) {
          continue;
        }
        const move = moveAcross(tileIndex, next, heading !== noHeading && next !== heading);
        if (move !== null) {
          moves.push(move);
        }
      }
      return moves;
    },
    isGoal: (tileIndex) => goals.has(tileIndex),
    leastCostToGoal: (tileIndex) => {
      const column = tileIndex % widthTiles;
      const row = Math.floor(tileIndex / widthTiles);
      let least = Number.POSITIVE_INFINITY;
      for (const goal of goalTiles) {
        const across = Math.abs(goal.column - column);
        const down = Math.abs(goal.row - row);
        least = Math.min(least, across + down + (across > 0 && down > 0 ? weights.bendPenaltyTiles : 0));
      }
      return least === Number.POSITIVE_INFINITY ? 0 : least;
    },
    distanceToGoal: (tileIndex) => {
      const column = tileIndex % widthTiles;
      const row = Math.floor(tileIndex / widthTiles);
      return Math.min(...goalTiles.map((goal) => Math.hypot(goal.column - column, goal.row - row)));
    },
  };
}
