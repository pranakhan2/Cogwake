// The loop the guidance has in mind for the home island: a closed route
// past the depot and each kind of land (the same survey world generation
// guarantees, findLoopNearSites), laid as the island's first loop, with a
// station beside the depot and one some way round, near forest or rock the
// depot's carts do not reach, so the first train has goods to fetch.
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
  /** What may stand by the distant station: a quarry only, where the depot has no rock in reach. */
  readonly distantProducerKinds: readonly DistantProducerKind[];
}

/** The stations stand far enough apart round the loop to need a train, near enough that the first runs are quick. */
const fewestTilesBetweenStations = 12;
const mostTilesBetweenStations = 30;
/** On a small loop, the stations stand at least this much short of halfway round from each other. */
const shortLoopAllowanceTiles = 4;
/** How deep into each terrain patch, from its edge nearest the depot, the short loop may go. */
const nearestEdgeDepthTiles = 3;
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
  const patches = patchTerrains.map((terrain) => ({ name: terrain, tiles: islandTiles.filter((tile) => tileAt(state.map, tile)?.terrain === terrain) }));
  const beyondTheDepot = patches.map((patch) => ({ ...patch, tiles: patch.tiles.filter((tile) => isBeyondCartReach(state, data, depot.tile, tile)) }));
  // The shortest loop with its far station out of the depot's carts' reach, so its goods go by
  // train: out to the nearest edge of each patch beyond them (on a large island a whole patch can
  // lie far off), or past whole patches, whichever is shorter. Failing both, the shortest loop
  // whose far station the depot's carts also reach.
  const nearestEdges = (from: readonly SurveySite[]) => from.map((patch) => nearestEdgeOf(patch, depot.tile));
  const strict = [surveyPassing(state, data, depot, nearestEdges(beyondTheDepot), true), surveyPassing(state, data, depot, patches, true)];
  const lenient = () => [surveyPassing(state, data, depot, nearestEdges(patches), false), surveyPassing(state, data, depot, patches, false)];
  return shortestOf(strict) ?? shortestOf(lenient());
}

function shortestOf(plans: readonly (HomeLoopPlan | null)[]): HomeLoopPlan | null {
  const found = plans.filter((plan): plan is HomeLoopPlan => plan !== null);
  return found.sort((first, second) => first.tiles.length - second.tiles.length)[0] ?? null;
}

/** Only the patch's tiles at most a few tiles farther from the depot than its nearest. */
function nearestEdgeOf(patch: SurveySite, depotTile: TileCoordinate): SurveySite {
  const distance = (tile: TileCoordinate) => chebyshevDistanceTiles(tile, depotTile);
  const nearest = Math.min(...patch.tiles.map(distance));
  if (!Number.isFinite(nearest)) {
    return patch;
  }
  return { name: patch.name, tiles: patch.tiles.filter((tile) => distance(tile) <= nearest + nearestEdgeDepthTiles) };
}

function surveyPassing(state: GameState, data: GameData, depot: Building, patches: readonly SurveySite[], distantBeyondTheDepot: boolean): HomeLoopPlan | null {
  const sites: SurveySite[] = [{ name: 'depot', tiles: [depot.tile] }, ...patches];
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
  const distantStationIndex = chooseDistantStation(state, data, depot, tiles, stationable, depotStationIndex, distantProducerKinds, distantBeyondTheDepot);
  if (distantStationIndex === null) {
    return null;
  }
  return { tiles, depotStationTile: tileOfLoop(tiles, depotStationIndex), distantStationTile: tileOfLoop(tiles, distantStationIndex), distantProducerKinds };
}

/** The map as it was before anything but the depot stood on it, so the survey never changes. */
function mapWithOnlyTheDepot(map: TileMap, depot: Building): TileMap {
  const depotIndex = depot.tile.row * map.widthTiles + depot.tile.column;
  return { ...map, tiles: map.tiles.map((tile, index) => (index === depotIndex || tile.buildingId === null ? tile : { ...tile, buildingId: null })) };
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
  beyondTheDepot: boolean,
): number | null {
  const loopKeys = new Set(tiles.map(tileKeyOf));
  const producerSites = producerKinds
    .flatMap((kind) => acceptableSites(state, data, kind, homeIslandId))
    .filter((site) => !loopKeys.has(tileKeyOf(site)) && isBeyondCartReach(state, data, depot.tile, site));
  const fewestApart = Math.min(fewestTilesBetweenStations, Math.floor(tiles.length / 2) - shortLoopAllowanceTiles);
  const alongFromDepot = (index: number) => Math.min((index - depotIndex + tiles.length) % tiles.length, (depotIndex - index + tiles.length) % tiles.length);
  const candidates = tiles
    .map((_tile, index) => index)
    .filter((index) => stationable[index] === true && alongFromDepot(index) >= fewestApart && alongFromDepot(index) <= tiles.length / 2 - 2)
    .sort((first, second) => alongFromDepot(first) - alongFromDepot(second));
  // Beyond the depot's carts too, where it can be: they would take its goods into store by cart.
  const servesAProducer = (index: number) => {
    const tile = tileOfLoop(tiles, index);
    return (!beyondTheDepot || isBeyondCartReach(state, data, depot.tile, tile)) && producerSites.some((site) => chebyshevDistanceTiles(site, tile) <= distantStationNearTerrainTiles * 2 && isInCartReach(state, data, tile, site));
  };
  return candidates.find((index) => alongFromDepot(index) <= mostTilesBetweenStations && servesAProducer(index)) ?? candidates.find(servesAProducer) ?? null;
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
