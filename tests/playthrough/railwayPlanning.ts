// How the scripted player plans its railway. At the start it surveys a loop
// round the home island that passes near the depot and each kind of terrain
// (the same survey world generation guarantees, findLoopNearSites), and keeps
// those tiles clear. It lays the whole loop at once (all track loops), with a
// station beside the depot and one some way round, near a forest or rock the
// depot's carts do not reach. Side loops are planned in sideLoopPlanning.

import { gameData } from '../../src/game-data';
import {
  chebyshevDistanceTiles,
  findLoopNearSites,
  type SurveySite,
  type TileCoordinate,
  tileAt,
  trackGroundOf,
} from '../../src/simulation';
import { type DistantProducerKind, homeDepot, type LoopPlan } from './playerNotes';
import type { PlaythroughGame } from './playthroughGame';
import { isBeyondCartReach, isInCartReach, tileKeyOf } from './siteFinding';

/** The stations stand far enough apart round the loop to need a train, near enough that the first runs are quick. */
const fewestTilesBetweenStations = 12;
const mostTilesBetweenStations = 30;
/** On a small loop, the stations stand at least this much short of halfway round from each other. */
const shortLoopAllowanceTiles = 4;
/** The distant station stands this close to a forest or rock tile its producer can use. */
const distantStationNearTerrainTiles = 4;

export function surveyHomeLoop(game: PlaythroughGame): LoopPlan | null {
  const island = game.homeIsland();
  const depot = homeDepot(game);
  const patchTerrains = gameData.worldGeneration.islands.find((settings) => settings.role === 'home')?.terrainPatches.map((patch) => patch.terrain) ?? [];
  const sites: SurveySite[] = [
    { name: 'depot', tiles: [depot.tile] },
    ...patchTerrains.map((terrain) => ({ name: terrain, tiles: game.tilesOfTerrain(island, terrain) })),
  ];
  const closed = findLoopNearSites(trackGroundOf(game.state), island.id, sites, gameData.railway);
  if (closed === null) {
    return null;
  }
  const tiles = closed.slice(0, -1);
  const stationable = tiles.map((_tile, index) => isStationable(game, tiles, index));
  const depotStationIndex = nearestIndex(tiles, stationable, depot.tile, (index) => isInCartReach(game, depot, requireTile(tiles, index)));
  if (depotStationIndex === null) {
    return null;
  }
  const loopKeys = new Set(tiles.map(tileKeyOf));
  const quarryAtDepot = game.sitesFor('quarry', island).some((site) => !loopKeys.has(tileKeyOf(site)) && isInCartReach(game, depot, site));
  const distantProducerKinds: DistantProducerKind[] = quarryAtDepot ? ['lumberCamp', 'quarry'] : ['quarry'];
  const distantStationIndex = chooseDistantStation(game, tiles, stationable, depotStationIndex, distantProducerKinds);
  if (distantStationIndex === null) {
    return null;
  }
  return { tiles, tileKeys: new Set(tiles.map(tileKeyOf)), depotStationIndex, distantStationIndex, distantProducerKinds };
}

/** Straight through on land, with straight neighbours too, so the track stays straight under a platform. */
function isStationable(game: PlaythroughGame, tiles: readonly TileCoordinate[], index: number): boolean {
  return [-1, 0, 1].every((offset) => {
    const position = (index + offset + tiles.length) % tiles.length;
    const before = tiles[(position - 1 + tiles.length) % tiles.length];
    const after = tiles[(position + 1) % tiles.length];
    const tile = tiles[position];
    const isLand = tile !== undefined && tileAt(game.state.map, tile)?.terrain !== 'ocean';
    return isLand && before !== undefined && after !== undefined && (before.column === after.column || before.row === after.row);
  });
}

/**
 * The station some way round the loop, beside a site for one of the
 * producer kinds (a lumber camp or a quarry) that its carts would reach and the depot's would not, so the first
 * train has goods to carry. The nearest such station round the loop.
 */
function chooseDistantStation(
  game: PlaythroughGame,
  tiles: readonly TileCoordinate[],
  stationable: readonly boolean[],
  depotIndex: number,
  producerKinds: readonly DistantProducerKind[],
): number | null {
  const depot = homeDepot(game);
  const loopKeys = new Set(tiles.map(tileKeyOf));
  const producerSites = producerKinds
    .flatMap((kind) => game.sitesFor(kind, game.homeIsland()))
    .filter((site) => !loopKeys.has(tileKeyOf(site)) && isBeyondCartReach(game, depot, site));
  // On a small loop the stations may stand closer.
  const fewestBetween = Math.min(fewestTilesBetweenStations, Math.floor(tiles.length / 2) - shortLoopAllowanceTiles);
  const alongFromDepot = (index: number) => Math.min((index - depotIndex + tiles.length) % tiles.length, (depotIndex - index + tiles.length) % tiles.length);
  const candidates = tiles
    .map((_tile, index) => index)
    .filter((index) => stationable[index] && alongFromDepot(index) >= fewestBetween && alongFromDepot(index) <= tiles.length / 2 - 2)
    .sort((first, second) => alongFromDepot(first) - alongFromDepot(second));
  const servesAProducer = (index: number) => {
    const tile = requireTile(tiles, index);
    return producerSites.some((site) => chebyshevDistanceTiles(site, tile) <= distantStationNearTerrainTiles * 2 && isInCartReach(game, tile, site));
  };
  return candidates.find((index) => alongFromDepot(index) <= mostTilesBetweenStations && servesAProducer(index)) ?? candidates.find(servesAProducer) ?? null;
}

function nearestIndex(tiles: readonly TileCoordinate[], stationable: readonly boolean[], target: TileCoordinate, isAcceptable: (index: number) => boolean): number | null {
  let best: { index: number; distance: number } | null = null;
  tiles.forEach((tile, index) => {
    if (!stationable[index] || !isAcceptable(index)) {
      return;
    }
    const distance = Math.hypot(tile.column - target.column, tile.row - target.row);
    if (best === null || distance < best.distance) {
      best = { index, distance };
    }
  });
  return (best as { index: number; distance: number } | null)?.index ?? null;
}

function requireTile(tiles: readonly TileCoordinate[], index: number): TileCoordinate {
  const tile = tiles[(index + tiles.length) % tiles.length];
  if (tile === undefined) {
    throw new Error('The loop has no tiles');
  }
  return tile;
}

export function loopTile(plan: LoopPlan, index: number): TileCoordinate {
  return requireTile(plan.tiles, index);
}
