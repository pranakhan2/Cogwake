// Seeded, deterministic generation of the world: the islands the generation
// settings list, separated by open ocean, each with a river or inlet carved
// through it and low hills rising inland. Nothing here names an island but
// the one a new game begins on.
//
// Each attempt paints the islands and checks the coarse guarantees (terrain
// amounts, the terrain the first depot needs near it, harbour sites, the
// ocean gap); then carves the waterways, returns scraps of land a river cut
// off to the sea, raises the heights, chooses the home depot's site, and
// checks the finished-land guarantees (see finishedLandGuarantees),
// including that a loop of track can be built on every island. If any
// guarantee is missed, or an island got no waterway, it tries again with a seed derived from the original.

import { startingIslandRole, type GameData, type IslandGenerationSettings, type IslandRole, type WorldGenerationSettings } from '../../game-data';
import type { IslandId } from '../entityIds';
import { generateHeightField, settingsForIsland } from '../terrain/generateHeightField';
import type { HeightField } from '../terrain/heightField';
import { carveWaterways, type Waterway } from '../terrain/waterways';
import { fillEnclosedLakes, markCoasts, raiseIsland } from './coastline';
import { createOceanGrid, type GenerationGrid } from './generationGrid';
import { meetsPaintedGuarantees, type PlacedIsland } from './paintedGuarantees';
import { SeededRandom } from './SeededRandom';
import { meetsFinishedLandGuarantees } from './finishedLandGuarantees';
import { landPiecesOf, withoutLandScraps } from './landPieces';
import { growTerrainPatches } from './terrainPatches';
import { allCoordinatesOf, tileAt } from './tileMap';
import type { Island, Tile, TileCoordinate, TileMap } from './worldState';

export interface GeneratedWorld {
  readonly map: TileMap;
  readonly heights: HeightField;
  readonly waterways: readonly Waterway[];
  readonly islands: Record<IslandId, Island>;
  /** Where the home island's starting depot stands: the land tile nearest its centre where a depot fits. */
  readonly homeDepotTile: TileCoordinate;
}

/** There is one island per role, so the role makes a readable, stable id. */
export function islandIdFor(role: IslandRole): IslandId {
  return `island-${role}`;
}

/** The island a new game begins on. */
export const startingIslandId: IslandId = islandIdFor(startingIslandRole);

export function generateWorld(seed: number, data: GameData): GeneratedWorld {
  return keptAttempt(seed, data).world;
}

/** The attempt world generation keeps for a seed: its painted land, the seed it finished the land with, and the world. */
export interface KeptAttempt {
  readonly painted: PaintedWorld;
  readonly landSeed: number;
  readonly world: GeneratedWorld;
}

/** The first attempt whose land meets every guarantee; throws if none of the allowed attempts does. */
export function keptAttempt(seed: number, data: GameData): KeptAttempt {
  for (let attempt = 0; attempt < data.worldGeneration.maximumGenerationAttempts; attempt += 1) {
    const painted = paintAttempt(seed, attempt, data);
    const landSeed = seedForAttempt(seed, attempt);
    const world = painted === null ? null : finishLand(painted, landSeed, data);
    if (painted !== null && world !== null && everyIslandHasItsWaterway(world, data)) {
      return { painted, landSeed, world };
    }
  }
  throw new Error(`World generation failed for seed ${seed}; loosen worldGenerationSettings.`);
}

/**
 * The islands one attempt paints, before waterways and heights, or null if
 * they miss a coarse guarantee (see paintedGuarantees). Saves from before
 * waterways hold land painted this way.
 */
export function paintAttempt(seed: number, attempt: number, data: GameData): PaintedWorld | null {
  const settings = data.worldGeneration;
  const attemptSeed = seedForAttempt(seed, attempt);
  const sharedRandom = new SeededRandom(attemptSeed);
  const grid = createOceanGrid({ widthTiles: settings.mapWidthTiles, heightTiles: settings.mapHeightTiles });
  const placedIslands = settings.islands.map((islandSettings, islandIndex): IslandBeingPainted => {
    const random = islandSettings.hasOwnRandomStream ? new SeededRandom((attemptSeed ^ ownStreamMixer) + islandIndex) : sharedRandom;
    return { settings: islandSettings, centre: chooseIslandCentre(islandSettings, settings, random), random };
  });
  paintIslands(grid, placedIslands);
  return meetsPaintedGuarantees(grid, placedIslands, settings) ? toPaintedWorld(grid, placedIslands, data) : null;
}

/**
 * Carves the waterways, drops the scraps they cut off, raises the heights and
 * chooses the depot site; null if the finished land misses a guarantee.
 * Saves from before waterways are converted with the same steps.
 */
export function finishLand(painted: PaintedWorld, landSeed: number, data: GameData): GeneratedWorld | null {
  const heightSettings = data.worldGeneration.terrainHeights;
  const carved = carveWaterways(painted.map, painted.islands, landSeed, heightSettings);
  const map = withoutLandScraps(carved.map, Object.keys(painted.islands), data.worldGeneration.smallestLandPieceTiles);
  const heights = generateHeightField(map, painted.islands, landSeed, heightSettings);
  const homeIsland = painted.islands[startingIslandId];
  const homeDepotTile = homeIsland === undefined ? null : nearestTileWhereDepotFits(map, homeIsland, data);
  if (homeDepotTile === null) {
    return null;
  }
  const land = { map, heights, islands: painted.islands, homeIslandId: startingIslandId, homeDepotTile };
  return meetsFinishedLandGuarantees(land, data) ? { ...land, waterways: carved.waterways } : null;
}

/**
 * A new world promises every island the river or inlet its settings give it,
 * and that a river leaves its island in two pieces big enough to keep (not
 * one piece and a dropped scrap); otherwise it is generated again. Converted
 * saves keep the land they had, so finishLand does not ask this.
 */
function everyIslandHasItsWaterway(world: GeneratedWorld, data: GameData): boolean {
  return Object.values(world.islands).every((island) => {
    const waterway = settingsForIsland(data.worldGeneration.terrainHeights, island)?.waterway ?? null;
    if (waterway === null) {
      return true;
    }
    const carved = world.waterways.some((candidate) => candidate.islandId === island.id);
    const riverPieces = 2;
    return carved && (waterway.kind !== 'river' || landPiecesOf(world.map, island.id).length >= riverPieces);
  });
}

/** The land tile nearest the island's centre where a depot may stand; null if there is none. */
export function nearestTileWhereDepotFits(map: TileMap, island: Island, data: GameData): TileCoordinate | null {
  const allowedTerrain = data.buildings.depot.allowedTerrain;
  const sites = allCoordinatesOf(map).filter((coordinate) => {
    const tile = tileAt(map, coordinate);
    return tile !== null && tile.islandId === island.id && tile.buildingId === null && allowedTerrain.includes(tile.terrain);
  });
  const centre = island.centreTile;
  const distanceFromCentre = (coordinate: TileCoordinate) => Math.hypot(coordinate.column - centre.column, coordinate.row - centre.row);
  // Sorting is stable, so equally near sites keep row-by-row order: deterministic.
  return [...sites].sort((first, second) => distanceFromCentre(first) - distanceFromCentre(second))[0] ?? null;
}

/** Sets the streams of islands that draw their own apart from the shared one. */
const ownStreamMixer = 0x5bd1e995;

/** A placed island with the random stream its coast and patches are drawn from. */
interface IslandBeingPainted extends PlacedIsland {
  readonly random: SeededRandom;
}

/** Attempt 0 uses the seed itself, so a seed that works is never altered. */
function seedForAttempt(seed: number, attempt: number): number {
  const goldenRatioStep = 0x9e3779b9;
  return (seed + Math.imul(attempt, goldenRatioStep)) >>> 0;
}

function chooseIslandCentre(
  islandSettings: IslandGenerationSettings,
  worldSettings: WorldGenerationSettings,
  random: SeededRandom,
): TileCoordinate {
  const jitter = () => random.nextBetween(-islandSettings.centreJitterTiles, islandSettings.centreJitterTiles);
  return {
    column: Math.round(worldSettings.mapWidthTiles * islandSettings.centreFractionOfMapWidth + jitter()),
    row: Math.round(worldSettings.mapHeightTiles * islandSettings.centreFractionOfMapHeight + jitter()),
  };
}

function paintIslands(grid: GenerationGrid, placedIslands: readonly IslandBeingPainted[]): void {
  for (const island of placedIslands) {
    raiseIsland(grid, island.settings, island.centre, island.random);
  }
  fillEnclosedLakes(grid);
  markCoasts(grid, placedIslands.map((island) => island.settings));
  for (const island of placedIslands) {
    growTerrainPatches(grid, island.settings, island.centre, island.random);
  }
}

/** The islands as painted, before waterways and heights. */
export interface PaintedWorld {
  readonly map: TileMap;
  readonly islands: Record<IslandId, Island>;
}

function toPaintedWorld(grid: GenerationGrid, placedIslands: readonly PlacedIsland[], data: GameData): PaintedWorld {
  const tiles: Tile[] = grid.terrain.map((terrain, index) => {
    const role = grid.islandRole[index] ?? null;
    return { terrain, islandId: role === null ? null : islandIdFor(role), buildingId: null };
  });
  const islands: Record<IslandId, Island> = {};
  for (const island of placedIslands) {
    const id = islandIdFor(island.settings.role);
    islands[id] = {
      id,
      role: island.settings.role,
      name: data.islands[island.settings.role].displayName,
      centreTile: island.centre,
      settlerArrivalProgress: 0,
    };
  }
  return { map: { widthTiles: grid.widthTiles, heightTiles: grid.heightTiles, tiles }, islands };
}
