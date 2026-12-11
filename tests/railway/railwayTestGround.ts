// Hand-drawn ground for railway tests. Each character of a row is one tile:
// a digit is land of the home island at that height level, '~' is water,
// 'B' is home-island land (level 0) with a building on it, and 'i' is land of
// the iron island (level 0). Also small helpers for drawing routes and
// issuing ids.

import { railwaySettings, type RailwaySettings } from '../../src/game-data/railway';
import type { Tile, TileCoordinate } from '../../src/simulation/GameState';
import { layTrack } from '../../src/simulation/railway/layTrack';
import type { IssueRailwayId, Railway } from '../../src/simulation/railway/railwayState';
import type { TrackGround } from '../../src/simulation/railway/trackGround';
import type { HeightField } from '../../src/simulation/terrain/heightField';

export const homeIslandId = 'island-home';
export const ironIslandId = 'island-iron';

export function groundFromRows(rows: readonly string[]): TrackGround {
  const heightTiles = rows.length;
  const widthTiles = Math.max(...rows.map((row) => row.length));
  const tiles: Tile[] = [];
  const levels: number[] = [];
  for (let row = 0; row < heightTiles; row += 1) {
    for (let column = 0; column < widthTiles; column += 1) {
      const character = rows[row]?.[column] ?? '~';
      tiles.push(tileFor(character, column, row));
      levels.push(/[0-9]/.test(character) ? Number(character) : 0);
    }
  }
  const heights: HeightField = { widthTiles, heightTiles, levels };
  return { map: { widthTiles, heightTiles, tiles }, heights };
}

function tileFor(character: string, column: number, row: number): Tile {
  if (character === '~') {
    return { terrain: 'ocean', islandId: null, buildingId: null };
  }
  if (character === 'i') {
    return { terrain: 'grass', islandId: ironIslandId, buildingId: null };
  }
  if (character === 'B') {
    return { terrain: 'grass', islandId: homeIslandId, buildingId: `building-${column}-${row}` };
  }
  return { terrain: 'grass', islandId: homeIslandId, buildingId: null };
}

/** A flat home island of the given size, all level 0. */
export function flatGround(widthTiles: number, heightTiles: number): TrackGround {
  return groundFromRows(Array.from({ length: heightTiles }, () => '0'.repeat(widthTiles)));
}

export function at(column: number, row: number): TileCoordinate {
  return { column, row };
}

/** The tiles of straight runs joining the corners in turn, each corner listed once. */
export function path(...corners: readonly [number, number][]): TileCoordinate[] {
  const tiles: TileCoordinate[] = [];
  corners.forEach(([column, row], index) => {
    const previous = corners[index - 1];
    if (previous === undefined) {
      tiles.push(at(column, row));
      return;
    }
    const steps = Math.abs(column - previous[0]) + Math.abs(row - previous[1]);
    for (let step = 1; step <= steps; step += 1) {
      tiles.push(at(previous[0] + Math.sign(column - previous[0]) * step, previous[1] + Math.sign(row - previous[1]) * step));
    }
  });
  return tiles;
}

/** A rectangle of track round from (left, top) to (right, bottom), closed on its first tile. */
export function rectangleLoop(left: number, top: number, right: number, bottom: number): TileCoordinate[] {
  return path([left, top], [right, top], [right, bottom], [left, bottom], [left, top]);
}

export function idIssuer(): IssueRailwayId {
  let next = 1;
  return (category) => `${category}-${next++}`;
}

export const settings: RailwaySettings = railwaySettings;

/** Lays a route that must be buildable and returns the island's railway. */
export function lay(ground: TrackGround, railways: Record<string, Railway>, route: readonly TileCoordinate[], issueId: IssueRailwayId = idIssuer()): Railway {
  const result = layTrack(ground, railways, route, settings, issueId);
  if (!result.laid) {
    throw new Error(`Expected the route to be laid, but it was refused: ${JSON.stringify(result.plan.refusals)}`);
  }
  return result.railway;
}
