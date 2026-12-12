// The rules of laying a road, as moves for the route search (see
// routing/headingSearch): a road steps onto free land or existing road
// within its climb, crosses track straight over and at right angles where a
// level crossing may go, and bridges short stretches of water straight and
// level onto land of the same height. Existing road costs next to nothing to
// follow, so new roads join the network rather than run beside it.

import type { RoadSettings } from '../../game-data/roads';
import { noHeading, type HeadingSearchProblem, type SearchMove, type SearchStart } from '../routing/headingSearch';
import { freeCell, neighbourIndex, reverseHeading, roadAlongColumn, roadAlongRow, roadCell, runsAlongRow, trackCell, waterCell } from '../routing/routeGrid';
import type { RoadRouteGrid } from './roadRouteGrid';

/** Following a stretch of road that is already there costs this share of a new tile. */
const existingRoadShareOfNewTile = 0.25;
const headings = [0, 1, 2, 3];

export function roadRouteProblem(
  grid: RoadRouteGrid,
  starts: readonly SearchStart[],
  goals: ReadonlySet<number>,
  pull: Float32Array | null,
  settings: RoadSettings,
): HeadingSearchProblem {
  const { widthTiles, heightTiles, cells, levels, trackRuns } = grid;
  const weights = settings.routeDrawing;
  const pullAt = (index: number) => pull?.[index] ?? 0;
  const climbs = (from: number, to: number) => Math.abs((levels[from] ?? 0) - (levels[to] ?? 0));
  const isLand = (index: number) => cells[index] === freeCell || cells[index] === roadCell;
  const tileCost = (index: number) => (cells[index] === roadCell ? existingRoadShareOfNewTile : 1 + pullAt(index));
  const goalTiles = [...goals].map((index) => ({ column: index % widthTiles, row: Math.floor(index / widthTiles) }));

  const stepCost = (from: number, to: number, bends: boolean) =>
    tileCost(to) + (climbs(from, to) === 1 ? weights.slopePenaltyTiles : 0) + (bends ? weights.bendPenaltyTiles : 0);

  const moveAcross = (from: number, heading: number, bends: boolean): SearchMove | null => {
    const next = neighbourIndex(widthTiles, heightTiles, from, heading);
    if (next === null) {
      return null;
    }
    if (isLand(next)) {
      return climbs(from, next) <= settings.steepestRoadClimbLevels ? { tileIndex: next, heading, cost: stepCost(from, next, bends), crossed: [] } : null;
    }
    if (cells[next] === trackCell) {
      return levelCrossing(from, next, heading, bends);
    }
    return cells[next] === waterCell ? bridge(from, next, heading, bends) : null;
  };

  const levelCrossing = (from: number, track: number, heading: number, bends: boolean): SearchMove | null => {
    const isSquare = trackRuns[track] === (runsAlongRow(heading) ? roadAlongColumn : roadAlongRow);
    const beyond = neighbourIndex(widthTiles, heightTiles, track, heading);
    const limit = settings.steepestRoadClimbLevels;
    if (!isSquare || beyond === null || !isLand(beyond) || climbs(from, track) > limit || climbs(track, beyond) > limit) {
      return null;
    }
    return { tileIndex: beyond, heading, cost: 1 + stepCost(track, beyond, false) + weights.levelCrossingPenaltyTiles + (bends ? weights.bendPenaltyTiles : 0), crossed: [track] };
  };

  const bridge = (from: number, firstWater: number, heading: number, bends: boolean): SearchMove | null => {
    const water: number[] = [];
    let tile: number | null = firstWater;
    while (tile !== null && cells[tile] === waterCell) {
      water.push(tile);
      if (water.length > settings.longestRoadBridgeSpanTiles) {
        return null;
      }
      tile = neighbourIndex(widthTiles, heightTiles, tile, heading);
    }
    if (tile === null || !isLand(tile) || climbs(from, tile) !== 0) {
      return null;
    }
    const deckCost = water.length * (1 + weights.bridgeTilePenaltyTiles);
    return { tileIndex: tile, heading, cost: deckCost + tileCost(tile) + (bends ? weights.bendPenaltyTiles : 0), crossed: water };
  };

  return {
    tileCount: cells.length,
    starts,
    movesFrom: (tileIndex, heading) => {
      const moves: SearchMove[] = [];
      for (const next of headings) {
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
      const nearest = Math.min(...goalTiles.map((goal) => Math.abs(goal.column - column) + Math.abs(goal.row - row)));
      return Number.isFinite(nearest) ? nearest * existingRoadShareOfNewTile : 0;
    },
    distanceToGoal: (tileIndex) => {
      const column = tileIndex % widthTiles;
      const row = Math.floor(tileIndex / widthTiles);
      return Math.min(...goalTiles.map((goal) => Math.hypot(goal.column - column, goal.row - row)));
    },
  };
}
