// The land of one island as walkers and carts see it, and how long each step
// takes (docs/GAME_DESIGN.md section 8, "Roads, carts and walking").
//
// Every tile is one of:
// - blocked: water without a road bridge, land of another island, off the map;
// - a place: a building, or a railway station on the track. A place is only
//   entered or left, never passed through, and only across an edge from an
//   open tile that is not track ("adjacent" means the four edge neighbours;
//   for a station on straight track that leaves the two platform sides);
// - road (including a road bridge's deck, and a level crossing);
// - open ground (including plain track, which may be walked across).
// Steps go to any of the eight neighbours. A step between two road tiles
// that share an edge, or between a road and a place beside it, runs at road
// pace. Every other step is off-road: √2 long on a diagonal, which may not
// cut past a blocked tile or a place; twice as slow (by the slope factor) for
// one level up or down; impossible for two levels or more. Carts (a pace
// that keepsOffTrack) cross a railway line but never step from one plain
// track tile to another. Costs are the same both ways, so a path searched
// from a destination serves to it.

import type { TravelPace } from '../../game-data/roads';
import type { IslandId } from '../entityIds';
import { allTrackTiles } from '../railway/railwayLayout';
import type { Railway } from '../railway/railwayState';
import { tileKey } from '../railway/tileSteps';
import { heightLevelAt, type HeightField } from '../terrain/heightField';
import type { TileCoordinate, TileMap } from '../world/worldState';
import type { RoadNetwork } from './roadState';

export type TravelCell = 'blocked' | 'place' | 'road' | 'ground';

export interface TravelGrid {
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly islandId: IslandId;
  readonly cells: readonly TravelCell[];
  readonly levels: readonly number[];
  readonly isTrack: readonly boolean[];
}

export interface TravelGridSources {
  readonly map: TileMap;
  readonly heights: HeightField;
  readonly roads: RoadNetwork;
  readonly railway: Railway | null;
}

export function buildTravelGrid(sources: TravelGridSources, islandId: IslandId): TravelGrid {
  const { map, heights, roads, railway } = sources;
  const trackKeys = new Set(railway === null ? [] : allTrackTiles(railway).map((track) => tileKey(track.tile)));
  const stationKeys = new Set(railway === null ? [] : Object.values(railway.stations).map((station) => tileKey(station.tile)));
  const cells: TravelCell[] = [];
  const levels: number[] = [];
  const isTrack: boolean[] = [];
  for (let row = 0; row < map.heightTiles; row += 1) {
    for (let column = 0; column < map.widthTiles; column += 1) {
      const tile = map.tiles[row * map.widthTiles + column];
      const key = tileKey({ column, row });
      const road = roads.tilesByKey[key];
      const onIsland = tile !== undefined && tile.islandId === islandId && tile.terrain !== 'ocean';
      const roadHere = road !== undefined && road.islandId === islandId;
      const isPlace = onIsland && (tile.buildingId !== null || stationKeys.has(key));
      cells.push(isPlace ? 'place' : roadHere ? 'road' : onIsland ? 'ground' : 'blocked');
      levels.push(road?.level ?? heightLevelAt(heights, { column, row }));
      isTrack.push(trackKeys.has(key));
    }
  }
  return { widthTiles: map.widthTiles, heightTiles: map.heightTiles, islandId, cells, levels, isTrack };
}

export function indexOfTile(grid: TravelGrid, tile: TileCoordinate): number | null {
  const inside = tile.column >= 0 && tile.row >= 0 && tile.column < grid.widthTiles && tile.row < grid.heightTiles;
  return inside ? tile.row * grid.widthTiles + tile.column : null;
}

export function tileOfIndex(grid: TravelGrid, index: number): TileCoordinate {
  return { column: index % grid.widthTiles, row: Math.floor(index / grid.widthTiles) };
}

const isOpen = (cell: TravelCell | undefined) => cell === 'road' || cell === 'ground';

/** Seconds to step between two neighbouring tiles, or null if the step is not possible. */
export function stepSeconds(grid: TravelGrid, pace: TravelPace, fromIndex: number, toIndex: number): number | null {
  const from = tileOfIndex(grid, fromIndex);
  const to = tileOfIndex(grid, toIndex);
  const fromCell = grid.cells[fromIndex];
  const toCell = grid.cells[toIndex];
  const isDiagonal = from.column !== to.column && from.row !== to.row;
  const levelStep = Math.abs((grid.levels[fromIndex] ?? 0) - (grid.levels[toIndex] ?? 0));
  if (toCell === 'blocked' || toCell === undefined || levelStep > 1) {
    return null;
  }
  const touchesPlace = fromCell === 'place' || toCell === 'place';
  const besidePlaceIsTrack = (toCell === 'place' && grid.isTrack[fromIndex] === true) || (fromCell === 'place' && grid.isTrack[toIndex] === true);
  if (touchesPlace && (isDiagonal || besidePlaceIsTrack)) {
    return null;
  }
  const runsAlongTrack = grid.isTrack[fromIndex] === true && grid.isTrack[toIndex] === true && fromCell !== 'road' && toCell !== 'road';
  if (pace.keepsOffTrack === true && runsAlongTrack) {
    return null;
  }
  if (isDiagonal) {
    const cornerA = indexOfTile(grid, { column: to.column, row: from.row });
    const cornerB = indexOfTile(grid, { column: from.column, row: to.row });
    if (cornerA === null || cornerB === null || !isOpen(grid.cells[cornerA]) || !isOpen(grid.cells[cornerB])) {
      return null;
    }
  }
  const onRoad = !isDiagonal && (fromCell === 'road' || toCell === 'road') && (fromCell !== 'ground' && toCell !== 'ground');
  if (onRoad) {
    return 1 / pace.onRoadTilesPerSecond;
  }
  const lengthTiles = isDiagonal ? Math.SQRT2 : 1;
  const slopeFactor = levelStep === 1 ? pace.offRoadSlopeSpeedFactor : 1;
  return lengthTiles / (pace.offRoadTilesPerSecond * slopeFactor);
}

/** The indices of the eight neighbours of a tile that lie on the map. */
export function neighbourIndices(grid: TravelGrid, index: number): number[] {
  const tile = tileOfIndex(grid, index);
  const indices: number[] = [];
  for (let rowStep = -1; rowStep <= 1; rowStep += 1) {
    for (let columnStep = -1; columnStep <= 1; columnStep += 1) {
      const neighbour = indexOfTile(grid, { column: tile.column + columnStep, row: tile.row + rowStep });
      if ((columnStep !== 0 || rowStep !== 0) && neighbour !== null) {
        indices.push(neighbour);
      }
    }
  }
  return indices;
}
