// Finds the gentlest path over the tile grid: steps go only across tile
// edges (never diagonally), every step costs one, and every change of
// direction costs extra, so among paths of similar length the one with the
// fewest bends wins. Track and sea routes are both laid this way, which keeps
// rails to long straights and few curves and keeps ships from zig-zagging.
//
// The search is Dijkstra's algorithm over (tile, direction of arrival), so
// the cost of a bend can depend on how a tile was entered. It is fully
// deterministic: ties are broken by the order in which tiles were reached.

import { isInsideMap, isSameTile } from '../world/tileMap';
import type { MapDimensions, TileCoordinate } from '../world/worldState';
import { MinimumPriorityQueue } from './minimumPriorityQueue';

/** The four ways a single edge step can go: north, east, south, west. */
export const edgeStepDirections: readonly TileCoordinate[] = [
  { column: 0, row: -1 },
  { column: 1, row: 0 },
  { column: 0, row: 1 },
  { column: -1, row: 0 },
];

/**
 * Extra cost of a bend, in steps. Below one, so a bend never makes a path
 * longer than needed; it only decides between paths of equal length and
 * prefers one extra step over two extra bends.
 */
const bendCostInSteps = 0.6;

/** Marks the start tiles, which were not entered from any direction. */
const noDirection = -1;

export interface GentlestPathRules {
  readonly map: MapDimensions;
  /** The path may begin on any of these tiles. */
  readonly startTiles: readonly TileCoordinate[];
  /** The path ends on the first tile reached that this accepts. */
  readonly isDestination: (tile: TileCoordinate) => boolean;
  /** Whether the path may step onto this tile (destinations included) by a step in `stepDirection`. */
  readonly mayEnter: (tile: TileCoordinate, stepDirection: TileCoordinate) => boolean;
  /** Whether the path may change direction on this tile. Start tiles always may. */
  readonly mayBendOn: (tile: TileCoordinate) => boolean;
}

interface SearchNode {
  readonly tile: TileCoordinate;
  readonly arrivalDirection: number;
  readonly cost: number;
  readonly previous: SearchNode | null;
}

/** The tiles of the gentlest path from a start tile to a destination inclusive, or null if there is none. */
export function findGentlestPath(rules: GentlestPathRules): TileCoordinate[] | null {
  const frontier = new MinimumPriorityQueue<SearchNode>();
  const settled = new Set<string>();
  for (const startTile of rules.startTiles) {
    frontier.add({ tile: startTile, arrivalDirection: noDirection, cost: 0, previous: null }, 0);
  }
  for (let node = frontier.takeSmallest(); node !== undefined; node = frontier.takeSmallest()) {
    const key = searchStateKey(node.tile, node.arrivalDirection);
    if (settled.has(key)) {
      continue;
    }
    settled.add(key);
    if (rules.isDestination(node.tile)) {
      return tilesLeadingTo(node);
    }
    for (const next of nextSteps(node, rules)) {
      if (!settled.has(searchStateKey(next.tile, next.arrivalDirection))) {
        frontier.add(next, next.cost);
      }
    }
  }
  return null;
}

function nextSteps(node: SearchNode, rules: GentlestPathRules): SearchNode[] {
  const steps: SearchNode[] = [];
  edgeStepDirections.forEach((direction, directionIndex) => {
    const tile = { column: node.tile.column + direction.column, row: node.tile.row + direction.row };
    const comesBack = node.previous !== null && isSameTile(tile, node.previous.tile);
    if (comesBack || !isInsideMap(rules.map, tile) || !rules.mayEnter(tile, direction)) {
      return;
    }
    const bends = node.arrivalDirection !== noDirection && node.arrivalDirection !== directionIndex;
    if (bends && !rules.mayBendOn(node.tile)) {
      return;
    }
    const cost = node.cost + 1 + (bends ? bendCostInSteps : 0);
    steps.push({ tile, arrivalDirection: directionIndex, cost, previous: node });
  });
  return steps;
}

function tilesLeadingTo(node: SearchNode): TileCoordinate[] {
  const tiles: TileCoordinate[] = [];
  for (let step: SearchNode | null = node; step !== null; step = step.previous) {
    tiles.push({ column: step.tile.column, row: step.tile.row });
  }
  return tiles.reverse();
}

function searchStateKey(tile: TileCoordinate, arrivalDirection: number): string {
  return `${tile.column},${tile.row},${arrivalDirection}`;
}

/** Path length in tiles: the number of edge steps between the first and last tile. */
export function pathLengthTiles(tiles: readonly TileCoordinate[]): number {
  return Math.max(0, tiles.length - 1);
}
