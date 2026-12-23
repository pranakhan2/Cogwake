// Giving the land of a save from before heights and waterways its heights
// and waterways, for the save's own seed, with the same steps as world
// generation (see world/generateWorld: finishLand). Carving keeps off
// building tiles, but it may still cut a building off from the rest of its
// island, take the terrain a building needs from beside it, or leave no room
// for a loop of track. Such saves were all made with the small islands of
// smallIslandsWorldGeneration, so their land is held to those islands'
// guarantees, never regrown. The land is converted only when none of that
// happens: every building keeps its tile and the terrain it needs nearby,
// each island's buildings stay on one piece of land, and the finished-land
// guarantees (a loop on every island, the depot's carts reaching a lumber
// camp and a farm site) still hold with the buildings in place. Otherwise
// the save is too old to convert.

import type { GameData } from '../../game-data';
import { smallIslandsWorldGenerationSettings } from '../../game-data/smallIslandsWorldGeneration';
import type { Building } from '../economy/buildingState';
import type { BuildingId, IslandId } from '../entityIds';
import { generateHeightField } from '../terrain/generateHeightField';
import type { HeightField } from '../terrain/heightField';
import { carveWaterways, type Waterway } from '../terrain/waterways';
import { meetsFinishedLandGuarantees } from '../world/finishedLandGuarantees';
import { nearestTileWhereDepotFits, startingIslandId } from '../world/generateWorld';
import { landPiecesOf, withoutLandScraps } from '../world/landPieces';
import { allNeighboursOf, tileAt } from '../world/tileMap';
import type { Island, TileMap } from '../world/worldState';

export interface ConvertedLand {
  readonly map: TileMap;
  readonly heights: HeightField;
  readonly waterways: readonly Waterway[];
}

/** The land with heights and waterways added, or null if adding them would spoil a building or a guarantee. */
export function convertLand(
  oldMap: TileMap,
  islands: Readonly<Record<IslandId, Island>>,
  buildings: Readonly<Record<BuildingId, Building>>,
  seed: number,
  currentData: GameData,
): ConvertedLand | null {
  // Every save this old was made with the small islands, so it is held to their guarantees.
  const data: GameData = { ...currentData, worldGeneration: smallIslandsWorldGenerationSettings };
  const carved = carveWaterways(oldMap, islands, seed, data.worldGeneration.terrainHeights);
  const map = withoutLandScraps(carved.map, Object.keys(islands), data.worldGeneration.smallestLandPieceTiles);
  const everyBuildingKept = Object.values(buildings).every((building) => keepsItsGround(oldMap, map, building, data));
  if (!everyBuildingKept || !Object.keys(islands).every((islandId) => buildingsShareOnePiece(map, islandId, buildings))) {
    return null;
  }
  const heights = generateHeightField(map, islands, seed, data.worldGeneration.terrainHeights);
  const homeIslandId = startingIslandId;
  const homeIsland = islands[homeIslandId];
  const homeDepot = Object.values(buildings).find((building) => building.kind === 'depot' && building.islandId === homeIslandId);
  const homeDepotTile = homeDepot?.tile ?? (homeIsland === undefined ? null : nearestTileWhereDepotFits(map, homeIsland, data));
  if (homeDepotTile === null) {
    return null;
  }
  const land = { map, heights, islands, homeIslandId, homeDepotTile };
  return meetsFinishedLandGuarantees(land, data) ? { map, heights, waterways: carved.waterways } : null;
}

/** The building's tile is unchanged and the terrain it must stand on or next to is still there. */
function keepsItsGround(oldMap: TileMap, map: TileMap, building: Building, data: GameData): boolean {
  const before = tileAt(oldMap, building.tile);
  const after = tileAt(map, building.tile);
  if (before === null || after === null || before.terrain !== after.terrain || after.islandId !== building.islandId || after.buildingId !== building.id) {
    return false;
  }
  const required = data.buildings[building.kind].mustBeOnOrNextTo;
  return required === null || [building.tile, ...allNeighboursOf(map, building.tile)].some((nearby) => tileAt(map, nearby)?.terrain === required);
}

function buildingsShareOnePiece(map: TileMap, islandId: IslandId, buildings: Readonly<Record<BuildingId, Building>>): boolean {
  const onIsland = Object.values(buildings).filter((building) => building.islandId === islandId);
  if (onIsland.length === 0) {
    return true;
  }
  const pieceOfKey = new Map<string, number>();
  landPiecesOf(map, islandId).forEach((piece, index) => piece.forEach((tile) => pieceOfKey.set(`${tile.column},${tile.row}`, index)));
  const pieces = new Set(onIsland.map((building) => pieceOfKey.get(`${building.tile.column},${building.tile.row}`) ?? -1));
  return pieces.size === 1 && !pieces.has(-1);
}
