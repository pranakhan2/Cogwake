// The rules of laying a road, as moves for the route search (see
// routing/headingSearch): a road steps onto free land or existing road
// within its climb, crosses track straight over and at right angles where a
// level crossing may go, and bridges short stretches of water straight and
// level onto land of the same height. Existing road costs next to nothing
// to follow, so new roads join the network rather than run beside it, and
// an existing road bridge may be followed end to end.
//
// With `bendsRules`, the search may also climb too steeply, bridge too far or
// out of level, and run over track where no crossing may go, each at a cost
// greater than any detour (see routing/firstRuleBroken).

import type { RoadSettings } from '../../game-data/roads';
import { noHeading, type HeadingSearchProblem, type SearchMove, type SearchStart } from '../routing/headingSearch';
import { ruleBreakPenaltyTiles } from '../routing/firstRuleBroken';
import { bridgeRoadCell, freeCell, neighbourIndex, reverseHeading, roadAlongColumn, roadAlongRow, roadCell, runsAlongRow, trackCell, waterCell } from '../routing/routeGrid';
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
  bendsRules = false,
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
      const isTooSteep = climbs(from, next) > settings.steepestRoadClimbLevels;
      return !isTooSteep || bendsRules ? { tileIndex: next, heading, cost: stepCost(from, next, bends) + (isTooSteep ? ruleBreakPenaltyTiles : 0), crossed: [] } : null;
    }
    if (cells[next] === trackCell) {
      const crossing = levelCrossing(from, next, heading, bends);
      return crossing ?? (bendsRules ? { tileIndex: next, heading, cost: stepCost(from, next, bends) + ruleBreakPenaltyTiles, crossed: [] } : null);
    }
    if (cells[next] === bridgeRoadCell) {
      return alongBridge(next, heading, bends);
    }
    return cells[next] === waterCell ? bridge(from, next, heading, bends) : null;
  };

  /** Over an existing road bridge, end to end, onto the land beyond. */
  const alongBridge = (firstDeck: number, heading: number, bends: boolean): SearchMove | null => {
    const deck: number[] = [];
    let tile: number | null = firstDeck;
    while (tile !== null && cells[tile] === bridgeRoadCell) {
      deck.push(tile);
      tile = neighbourIndex(widthTiles, heightTiles, tile, heading);
    }
    if (tile === null || !isLand(tile) || climbs(firstDeck, tile) > settings.steepestRoadClimbLevels) {
      return null;
    }
    const cost = deck.length * existingRoadShareOfNewTile + tileCost(tile) + (bends ? weights.bendPenaltyTiles : 0);
    return { tileIndex: tile, heading, cost, crossed: deck };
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
      if (water.length > settings.longestRoadBridgeSpanTiles && !bendsRules) {
        return null;
      }
      tile = neighbourIndex(widthTiles, heightTiles, tile, heading);
    }
    if (tile === null || !isLand(tile)) {
      return null;
    }
    const breaksRule = water.length > settings.longestRoadBridgeSpanTiles || climbs(from, tile) !== 0;
    if (breaksRule && !bendsRules) {
      return null;
    }
    const deckCost = water.length * (1 + weights.bridgeTilePenaltyTiles);
    const cost = deckCost + tileCost(tile) + (bends ? weights.bendPenaltyTiles : 0) + (breaksRule ? ruleBreakPenaltyTiles : 0);
    return { tileIndex: tile, heading, cost, crossed: water };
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
