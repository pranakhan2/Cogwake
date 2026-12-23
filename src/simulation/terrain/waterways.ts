// Each island (but one whose settings give it none) gets one waterway that a loop of track must bridge or go
// around (GAME_DESIGN.md section 4, "The land"). World generation carves it
// into the finished map, then drops any scraps of land it cut off (see
// world/landPieces) and generates heights on the result.
//
// - A river cuts right across the island from sea to sea, splitting its land
//   in two, so a loop that reaches both parts must bridge it.
// - An inlet is a narrow bay running partway in, which a loop either bridges
//   or goes round the head of.
//
// Waterways are ocean tiles (islandId null), joined to the open sea, one or
// two tiles wide so a straight bridge can always span them. They wander
// through grass in preference to fertile soil, forest, rock or ore, and keep
// clear of the island centre, where the first depot and its forest and soil
// stand. Grass on their banks becomes shore. Heights should be generated
// after carving, so the banks are level 0 and bridges across are level.

import type { TerrainKind } from '../../game-data';
import { terrainHeightSettings, type TerrainHeightSettings, type WaterwaySettings } from '../../game-data/terrainHeights';
import type { IslandId } from '../entityIds';
import { SeededRandom } from '../world/SeededRandom';
import { allNeighboursOf, edgeNeighboursOf, tileAt, tilesOfIslandOn } from '../world/tileMap';
import type { Island, Tile, TileCoordinate, TileMap } from '../world/worldState';
import { cheapestTilePath } from './cheapestTilePath';
import { settingsForIsland } from './generateHeightField';
import { isWaterTile } from './waterDistance';

export interface Waterway {
  readonly islandId: IslandId;
  readonly settings: WaterwaySettings;
  /** The tiles turned to water, from the sea inland (for a river, from one sea to the other). */
  readonly waterTiles: readonly TileCoordinate[];
}

export interface CarvedWorld {
  readonly map: TileMap;
  readonly waterways: readonly Waterway[];
}

/** What a waterway prefers to run through: grass and shore are cheap, rock and ore dear. */
const entryPriceByTerrain: Readonly<Record<TerrainKind, number>> = {
  ocean: 1,
  shore: 1,
  grass: 1,
  fertileSoil: 4,
  forest: 4,
  rock: 12,
  ironOreDeposit: 12,
  coalSeam: 12,
  clayBed: 12,
  copperLode: 12,
  cliff: 12,
  aetherVein: 12,
};
/** Random extra price per tile, so waterways wander a little instead of running dead straight. */
const meanderPrice = 1.5;
/** The two mouths of a river lie this far either side of a random bearing from the centre. */
const riverMouthSpreadRadians = 1.25;
const waterwayStreamMixer = 0x165667b1;

export function carveWaterways(
  map: TileMap,
  islands: Readonly<Record<IslandId, Island>>,
  seed: number,
  settings: TerrainHeightSettings = terrainHeightSettings,
): CarvedWorld {
  const tiles: Tile[] = map.tiles.map((tile) => ({ ...tile }));
  const carved: TileMap = { widthTiles: map.widthTiles, heightTiles: map.heightTiles, tiles };
  const waterways: Waterway[] = [];
  Object.values(islands).forEach((island, islandIndex) => {
    const islandSettings = settingsForIsland(settings, island);
    const waterway = islandSettings?.waterway ?? null;
    if (waterway === null) {
      return;
    }
    const random = new SeededRandom((seed ^ waterwayStreamMixer) + islandIndex * 0x85ebca6b);
    const waterTiles = waterwayPath(carved, island, waterway, random);
    if (waterTiles !== null) {
      const widened = widen(carved, island, waterTiles, waterway.widthTiles);
      turnToWater(carved, widened);
      waterways.push({ islandId: island.id, settings: waterway, waterTiles: widened });
    }
  });
  return { map: carved, waterways };
}

function waterwayPath(
  map: TileMap,
  island: Island,
  settings: WaterwaySettings,
  random: SeededRandom,
): TileCoordinate[] | null {
  const mouths = mouthCandidates(map, island, settings);
  if (mouths.length === 0) {
    return null;
  }
  const bearing = random.nextBetween(0, 2 * Math.PI);
  const meander = meanderPrices(map, random);
  if (settings.kind === 'river') {
    const firstMouth = nearestBearing(mouths, island.centreTile, bearing + riverMouthSpreadRadians);
    const secondMouth = nearestBearing(mouths, island.centreTile, bearing - riverMouthSpreadRadians);
    return pathInland(map, island, settings, firstMouth, secondMouth, meander);
  }
  // A mouth on a thin headland may have no inland way to its head, so the next mouths round are tried.
  for (const mouth of byBearing(mouths, island.centreTile, bearing)) {
    const path = pathInland(map, island, settings, mouth, inletHead(island, settings, mouth), meander);
    if (path !== null && path.length > 1) {
      return path;
    }
  }
  return null;
}

/** Shore tiles of the island with open sea along an edge, outside the clear area round the centre. */
function mouthCandidates(map: TileMap, island: Island, settings: WaterwaySettings): TileCoordinate[] {
  return tilesOfIslandOn(map, island.id).filter(
    (coordinate) =>
      isIslandLand(map, island, coordinate) &&
      distanceTiles(coordinate, island.centreTile) > settings.clearanceFromCentreTiles &&
      edgeNeighboursOf(map, coordinate).some((neighbour) => isWaterTile(map, neighbour)),
  );
}

/** The island tile `inletLengthTiles` from the mouth towards the centre, stopping short of the clear area. */
function inletHead(island: Island, settings: WaterwaySettings, mouth: TileCoordinate): TileCoordinate {
  const towardsCentre = Math.hypot(island.centreTile.column - mouth.column, island.centreTile.row - mouth.row);
  const reach = Math.min(settings.inletLengthTiles, towardsCentre - settings.clearanceFromCentreTiles - 1);
  const fraction = towardsCentre === 0 ? 0 : Math.max(0, reach) / towardsCentre;
  return {
    column: Math.round(mouth.column + (island.centreTile.column - mouth.column) * fraction),
    row: Math.round(mouth.row + (island.centreTile.row - mouth.row) * fraction),
  };
}

/** A path from `start` to `end` over island land, keeping off the coast and away from the centre. */
function pathInland(
  map: TileMap,
  island: Island,
  settings: WaterwaySettings,
  start: TileCoordinate,
  end: TileCoordinate,
  meander: readonly number[],
): TileCoordinate[] | null {
  return cheapestTilePath(map, start, end, (coordinate) => {
    const isEnd = coordinate.column === end.column && coordinate.row === end.row;
    const tile = tileAt(map, coordinate);
    const mayCarve =
      tile !== null &&
      tile.buildingId === null &&
      isIslandLand(map, island, coordinate) &&
      distanceTiles(coordinate, island.centreTile) > settings.clearanceFromCentreTiles &&
      (isEnd || !edgeNeighboursOf(map, coordinate).some((neighbour) => isWaterTile(map, neighbour)));
    if (!mayCarve) {
      return null;
    }
    return entryPriceByTerrain[tile.terrain] + (meander[coordinate.row * map.widthTiles + coordinate.column] ?? 0);
  });
}

/** For a two-tile-wide waterway, adds beside each tile the neighbour farther from the centre. */
function widen(map: TileMap, island: Island, path: readonly TileCoordinate[], widthTiles: number): TileCoordinate[] {
  if (widthTiles < 2) {
    return [...path];
  }
  const widened = new Map(path.map((coordinate) => [`${coordinate.column},${coordinate.row}`, coordinate]));
  for (const coordinate of path) {
    const outward = edgeNeighboursOf(map, coordinate)
      .filter((neighbour) => isIslandLand(map, island, neighbour) && tileAt(map, neighbour)?.buildingId === null)
      .sort((first, second) => distanceTiles(second, island.centreTile) - distanceTiles(first, island.centreTile))[0];
    if (outward !== undefined) {
      widened.set(`${outward.column},${outward.row}`, outward);
    }
  }
  return [...widened.values()];
}

function turnToWater(map: TileMap, waterTiles: readonly TileCoordinate[]): void {
  for (const coordinate of waterTiles) {
    map.tiles[coordinate.row * map.widthTiles + coordinate.column] = { terrain: 'ocean', islandId: null, buildingId: null };
  }
  for (const coordinate of waterTiles) {
    for (const bank of allNeighboursOf(map, coordinate)) {
      const tile = tileAt(map, bank);
      if (tile !== null && tile.terrain === 'grass') {
        map.tiles[bank.row * map.widthTiles + bank.column] = { ...tile, terrain: 'shore' };
      }
    }
  }
}

function meanderPrices(map: TileMap, random: SeededRandom): number[] {
  return map.tiles.map(() => random.nextBetween(0, meanderPrice));
}

/** Candidates sorted by how far their bearing from the centre is from `bearingRadians`, nearest first. */
function byBearing(candidates: readonly TileCoordinate[], centre: TileCoordinate, bearingRadians: number): TileCoordinate[] {
  const offBearing = (coordinate: TileCoordinate) => {
    const angle = Math.atan2(coordinate.row - centre.row, coordinate.column - centre.column);
    return Math.abs(Math.atan2(Math.sin(angle - bearingRadians), Math.cos(angle - bearingRadians)));
  };
  return [...candidates].sort((first, second) => offBearing(first) - offBearing(second));
}

function nearestBearing(candidates: readonly TileCoordinate[], centre: TileCoordinate, bearingRadians: number): TileCoordinate {
  return byBearing(candidates, centre, bearingRadians)[0] ?? centre;
}

function isIslandLand(map: TileMap, island: Island, coordinate: TileCoordinate): boolean {
  return tileAt(map, coordinate)?.islandId === island.id && !isWaterTile(map, coordinate);
}

function distanceTiles(first: TileCoordinate, second: TileCoordinate): number {
  return Math.hypot(first.column - second.column, first.row - second.row);
}
