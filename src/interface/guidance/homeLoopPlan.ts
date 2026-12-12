// The loop the guidance has in mind for the home island: a closed route
// past the depot and each kind of land (the same survey world generation
// guarantees, findLoopNearSites), laid in two stretches. The first runs
// from a station beside the depot to a station some way round, near forest
// or rock the depot's carts do not reach, so the first train has goods to
// fetch; the second closes the loop.
//
// The survey ignores every building but the first depot, so it gives the
// same loop all game long and the guidance never changes its mind; it is
// worked out once per world and remembered. Building suggestions keep off
// its tiles (see keptClearTileKeys).

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, findLoopNearSites, tileAt, trackGroundOf, type Building, type GameState, type SurveySite, type TileCoordinate, type TileMap } from '../../simulation';
import { acceptableSites, tileKeyOf, tilesOfIsland } from './buildingSites';
import { homeIslandId } from './islandFacts';
import { isBeyondCartReach, isInCartReach } from './travelReach';

export type DistantProducerKind = 'lumberCamp' | 'quarry';

export interface HomeLoopPlan {
  /** The loop's tiles in order, each once; the tile after the last is the first. */
  readonly tiles: readonly TileCoordinate[];
  readonly depotStationTile: TileCoordinate;
  readonly distantStationTile: TileCoordinate;
  /** From just before the depot's station to just past the distant one. */
  readonly firstStretch: readonly TileCoordinate[];
  /** The rest of the loop, from the end of the first stretch round to its start. */
  readonly closingStretch: readonly TileCoordinate[];
  /** What may stand by the distant station: a quarry only, where the depot has no rock in reach. */
  readonly distantProducerKinds: readonly DistantProducerKind[];
}

/** The first stretch is long enough to need a train, short enough to afford early. */
const shortestFirstStretchTiles = 12;
const longestFirstStretchTiles = 30;
/** On a small loop, the first stretch stops at least this much short of halfway round. */
const shortLoopStretchAllowanceTiles = 4;
/** The distant station stands this close to a forest or rock tile its producer can use. */
const distantStationNearTerrainTiles = 4;

const plansByMap = new WeakMap<TileMap, HomeLoopPlan | null>();

/** The plan for this world, or null where the survey finds no loop (the player then draws their own). */
export function homeLoopPlanOf(state: GameState, data: GameData): HomeLoopPlan | null {
  if (plansByMap.has(state.map)) {
    return plansByMap.get(state.map) ?? null;
  }
  const plan = surveyHomeLoop(state, data);
  plansByMap.set(state.map, plan);
  return plan;
}

function surveyHomeLoop(state: GameState, data: GameData): HomeLoopPlan | null {
  const depot = Object.values(state.buildings).find((building) => building.kind === 'depot' && building.islandId === homeIslandId);
  if (depot === undefined) {
    return null;
  }
  const islandTiles = tilesOfIsland(state, homeIslandId);
  const patchTerrains = data.worldGeneration.islands.find((settings) => settings.role === 'home')?.terrainPatches.map((patch) => patch.terrain) ?? [];
  const sites: SurveySite[] = [
    { name: 'depot', tiles: [depot.tile] },
    ...patchTerrains.map((terrain) => ({ name: terrain, tiles: islandTiles.filter((tile) => tileAt(state.map, tile)?.terrain === terrain) })),
  ];
  const closed = findLoopNearSites({ ...trackGroundOf(state), map: mapWithOnlyTheDepot(state.map, depot) }, homeIslandId, sites, data.railway);
  if (closed === null) {
    return null;
  }
  const tiles = closed.slice(0, -1);
  const stationable = tiles.map((_tile, index) => isStationable(state, tiles, index));
  const depotStationIndex = nearestIndex(tiles, stationable, depot.tile, (index) => isInCartReach(state, data, depot.tile, tileOfLoop(tiles, index)));
  if (depotStationIndex === null) {
    return null;
  }
  const loopKeys = new Set(tiles.map(tileKeyOf));
  const quarryAtDepot = acceptableSites(state, data, 'quarry', homeIslandId).some((site) => !loopKeys.has(tileKeyOf(site)) && isInCartReach(state, data, depot.tile, site));
  const distantProducerKinds: DistantProducerKind[] = quarryAtDepot ? ['lumberCamp', 'quarry'] : ['quarry'];
  const distantStationIndex = chooseDistantStation(state, data, depot, tiles, stationable, depotStationIndex, distantProducerKinds);
  if (distantStationIndex === null) {
    return null;
  }
  return { ...stretchesOf(tiles, depotStationIndex, distantStationIndex), distantProducerKinds };
}

/** The map as it was before anything but the depot stood on it, so the survey never changes. */
function mapWithOnlyTheDepot(map: TileMap, depot: Building): TileMap {
  const depotIndex = depot.tile.row * map.widthTiles + depot.tile.column;
  return { ...map, tiles: map.tiles.map((tile, index) => (index === depotIndex || tile.buildingId === null ? tile : { ...tile, buildingId: null })) };
}

/** Splits the loop at the two stations: the shorter way round between them first, starting a tile before the depot's station. */
function stretchesOf(tiles: readonly TileCoordinate[], depotStationIndex: number, distantStationIndex: number) {
  const forwardSteps = (distantStationIndex - depotStationIndex + tiles.length) % tiles.length;
  const goesForward = forwardSteps <= tiles.length / 2;
  const ordered = goesForward ? tiles : [...tiles].reverse();
  const startIndex = goesForward ? depotStationIndex : tiles.length - 1 - depotStationIndex;
  const stretchLength = Math.min(forwardSteps, tiles.length - forwardSteps);
  const rotated = [...ordered.slice(startIndex - 1), ...ordered.slice(0, startIndex - 1)];
  return {
    tiles,
    depotStationTile: tileOfLoop(tiles, depotStationIndex),
    distantStationTile: tileOfLoop(tiles, distantStationIndex),
    firstStretch: rotated.slice(0, stretchLength + 3),
    closingStretch: [...rotated.slice(stretchLength + 2), tileOfLoop(rotated, 0)],
  };
}

/** Straight through on land, with straight neighbours too, so the track stays straight under a platform. */
function isStationable(state: GameState, tiles: readonly TileCoordinate[], index: number): boolean {
  return [-1, 0, 1].every((offset) => {
    const position = index + offset;
    const before = tileOfLoop(tiles, position - 1);
    const after = tileOfLoop(tiles, position + 1);
    const isLand = tileAt(state.map, tileOfLoop(tiles, position))?.terrain !== 'ocean';
    return isLand && (before.column === after.column || before.row === after.row);
  });
}

/**
 * The station some way round the loop, nearest the depot's, beside a site
 * for one of the producer kinds that its carts would reach and the depot's
 * would not, so the first train has goods to carry.
 */
function chooseDistantStation(
  state: GameState,
  data: GameData,
  depot: Building,
  tiles: readonly TileCoordinate[],
  stationable: readonly boolean[],
  depotIndex: number,
  producerKinds: readonly DistantProducerKind[],
): number | null {
  const loopKeys = new Set(tiles.map(tileKeyOf));
  const producerSites = producerKinds
    .flatMap((kind) => acceptableSites(state, data, kind, homeIslandId))
    .filter((site) => !loopKeys.has(tileKeyOf(site)) && isBeyondCartReach(state, data, depot.tile, site));
  const shortestStretch = Math.min(shortestFirstStretchTiles, Math.floor(tiles.length / 2) - shortLoopStretchAllowanceTiles);
  const alongFromDepot = (index: number) => Math.min((index - depotIndex + tiles.length) % tiles.length, (depotIndex - index + tiles.length) % tiles.length);
  const candidates = tiles
    .map((_tile, index) => index)
    .filter((index) => stationable[index] === true && alongFromDepot(index) >= shortestStretch && alongFromDepot(index) <= tiles.length / 2 - 2)
    .sort((first, second) => alongFromDepot(first) - alongFromDepot(second));
  const servesAProducer = (index: number) => {
    const tile = tileOfLoop(tiles, index);
    return producerSites.some((site) => chebyshevDistanceTiles(site, tile) <= distantStationNearTerrainTiles * 2 && isInCartReach(state, data, tile, site));
  };
  return candidates.find((index) => alongFromDepot(index) <= longestFirstStretchTiles && servesAProducer(index)) ?? candidates.find(servesAProducer) ?? null;
}

function nearestIndex(tiles: readonly TileCoordinate[], stationable: readonly boolean[], target: TileCoordinate, isAcceptable: (index: number) => boolean): number | null {
  const distance = (index: number) => Math.hypot(tileOfLoop(tiles, index).column - target.column, tileOfLoop(tiles, index).row - target.row);
  const candidates = tiles.map((_tile, index) => index).filter((index) => stationable[index] === true && isAcceptable(index));
  return candidates.sort((first, second) => distance(first) - distance(second))[0] ?? null;
}

function tileOfLoop(tiles: readonly TileCoordinate[], index: number): TileCoordinate {
  const tile = tiles[((index % tiles.length) + tiles.length) % tiles.length];
  if (tile === undefined) {
    throw new Error('The loop has no tiles');
  }
  return tile;
}
