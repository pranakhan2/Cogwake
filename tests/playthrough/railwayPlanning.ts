// How the scripted player plans its railway. At the start it surveys a loop
// round the home island that passes near the depot and each kind of terrain
// (the same survey world generation guarantees, findLoopNearSites), and keeps
// those tiles clear. It lays the loop in two stretches: first from a station
// beside the depot to a station some way round, near a forest or rock the
// depot's carts do not reach; later the rest, which closes the loop. Branches
// are drawn as a human would drag them: from a plain straight tile of the
// main line, out at right angles, round obstacles, to where they are wanted.

import { gameData } from '../../src/game-data';
import {
  allTrackTiles,
  chebyshevDistanceTiles,
  findLoopNearSites,
  type Railway,
  type SurveySite,
  type TileCoordinate,
  tileAt,
  trackGroundOf,
  trackPieceAt,
  describeLayout,
} from '../../src/simulation';
import { type DistantProducerKind, homeDepot, type LoopPlan } from './playerNotes';
import type { PlaythroughGame } from './playthroughGame';
import { isBeyondCartReach, isInCartReach, tileKeyOf } from './siteFinding';

/** The first stretch is long enough to need a train, short enough to afford early. */
const shortestFirstStretchTiles = 12;
const longestFirstStretchTiles = 30;
/** On a small loop, the first stretch reaches at least this much short of halfway round. */
const shortLoopStretchAllowanceTiles = 4;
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
  const forwardSteps = (distantStationIndex - depotStationIndex + tiles.length) % tiles.length;
  const step = forwardSteps <= tiles.length / 2 ? 1 : -1;
  const ordered = step === 1 ? tiles : [...tiles].reverse();
  const startIndex = step === 1 ? depotStationIndex : tiles.length - 1 - depotStationIndex;
  const stretchLength = Math.min(forwardSteps, tiles.length - forwardSteps);
  const rotated = [...ordered.slice(startIndex - 1), ...ordered.slice(0, startIndex - 1)];
  const firstStretch = rotated.slice(0, stretchLength + 3);
  const closingStretch = [...rotated.slice(stretchLength + 2), requireTile(rotated, 0)];
  return {
    tiles,
    tileKeys: new Set(tiles.map(tileKeyOf)),
    depotStationIndex,
    distantStationIndex,
    firstStretch,
    closingStretch,
    distantProducerKinds,
  };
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
  // On a small loop the first stretch may be shorter, so the closing stretch is not all of the loop.
  const shortestStretch = Math.min(shortestFirstStretchTiles, Math.floor(tiles.length / 2) - shortLoopStretchAllowanceTiles);
  const alongFromDepot = (index: number) => Math.min((index - depotIndex + tiles.length) % tiles.length, (depotIndex - index + tiles.length) % tiles.length);
  const candidates = tiles
    .map((_tile, index) => index)
    .filter((index) => stationable[index] && alongFromDepot(index) >= shortestStretch && alongFromDepot(index) <= tiles.length / 2 - 2)
    .sort((first, second) => alongFromDepot(first) - alongFromDepot(second));
  const servesAProducer = (index: number) => {
    const tile = requireTile(tiles, index);
    return producerSites.some((site) => chebyshevDistanceTiles(site, tile) <= distantStationNearTerrainTiles * 2 && isInCartReach(game, tile, site));
  };
  return candidates.find((index) => alongFromDepot(index) <= longestFirstStretchTiles && servesAProducer(index)) ?? candidates.find(servesAProducer) ?? null;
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

/** How near the target a branch must end, and how short and long it may be, in tiles. */
export interface BranchLengths {
  readonly withinTiles: number;
  readonly shortestTiles: number;
  readonly longestTiles: number;
}

/**
 * A branch as the player would drag it: from a plain straight main-line tile
 * (no station, crossing or bridge), stepping out at right angles, then by the
 * fewest steps over free land a train could climb, to a tile within
 * `withinTiles` of `target`. Null if no such drag exists.
 */
export function branchDragTowards(
  game: PlaythroughGame,
  railway: Railway,
  target: TileCoordinate,
  lengths: BranchLengths,
  avoidTileKeys: ReadonlySet<string>,
): TileCoordinate[] | null {
  const layout = describeLayout(railway);
  const trackKeys = new Set(allTrackTiles(railway).map((trackTile) => tileKeyOf(trackTile.tile)));
  const mainTiles = railway.mainLine.tiles.map((trackTile) => trackTile.tile);
  const runsAcross = (index: number) => {
    const before = mainTiles[index - 1] ?? mainTiles[mainTiles.length - 1];
    const after = mainTiles[index + 1] ?? mainTiles[0];
    return before !== undefined && after !== undefined && before.row === after.row;
  };
  const junctions = mainTiles
    .map((tile, index) => ({ tile, across: runsAcross(index) }))
    .filter(({ tile }) => {
      const piece = trackPieceAt(layout, tile);
      return piece !== null && piece.shape === 'straight' && piece.stationId === null && !piece.isBridge && !piece.hasLevelCrossing;
    })
    .sort((first, second) => chebyshevDistanceTiles(first.tile, target) - chebyshevDistanceTiles(second.tile, target));
  for (const { tile: junction, across } of junctions.slice(0, 12)) {
    const outwards = across ? [{ column: 0, row: -1 }, { column: 0, row: 1 }] : [{ column: -1, row: 0 }, { column: 1, row: 0 }];
    for (const direction of outwards) {
      const first = { column: junction.column + direction.column, row: junction.row + direction.row };
      const path = freePathTo(game, new Set([...trackKeys, ...avoidTileKeys]), junction, first, target, lengths);
      if (path !== null) {
        return [junction, ...path];
      }
    }
  }
  return null;
}

/** Breadth-first over free land from `start`, never back next to the main line; the path from start to a tile near the target. */
function freePathTo(
  game: PlaythroughGame,
  trackKeys: ReadonlySet<string>,
  junction: TileCoordinate,
  start: TileCoordinate,
  target: TileCoordinate,
  { withinTiles, shortestTiles, longestTiles }: BranchLengths,
): TileCoordinate[] | null {
  const islandId = game.homeIsland().id;
  const reserved = new Set([...Object.values(game.state.roads.tilesByKey).map((road) => tileKeyOf(road.tile))]);
  const isFree = (tile: TileCoordinate) => {
    const mapTile = tileAt(game.state.map, tile);
    return mapTile !== null && mapTile.islandId === islandId && mapTile.terrain !== 'ocean' && mapTile.buildingId === null && !trackKeys.has(tileKeyOf(tile)) && !reserved.has(tileKeyOf(tile));
  };
  if (!isFree(start)) {
    return null;
  }
  const level = (tile: TileCoordinate) => game.state.heights.levels[tile.row * game.state.heights.widthTiles + tile.column] ?? 0;
  const cameFrom = new Map<string, TileCoordinate | null>([[tileKeyOf(start), null]]);
  const queue: { tile: TileCoordinate; length: number }[] = [{ tile: start, length: 1 }];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    if (chebyshevDistanceTiles(next.tile, target) <= withinTiles && next.length >= shortestTiles) {
      const path: TileCoordinate[] = [];
      for (let at: TileCoordinate | null | undefined = next.tile; at !== null && at !== undefined; at = cameFrom.get(tileKeyOf(at))) {
        path.unshift(at);
      }
      return path;
    }
    if (next.length >= longestTiles) {
      continue;
    }
    for (const step of [{ column: 1, row: 0 }, { column: -1, row: 0 }, { column: 0, row: 1 }, { column: 0, row: -1 }]) {
      const neighbour = { column: next.tile.column + step.column, row: next.tile.row + step.row };
      const nearMainLine = next.length < 2 && chebyshevDistanceTiles(neighbour, junction) <= 1;
      if (cameFrom.has(tileKeyOf(neighbour)) || nearMainLine || !isFree(neighbour) || Math.abs(level(neighbour) - level(next.tile)) > 1) {
        continue;
      }
      cameFrom.set(tileKeyOf(neighbour), next.tile);
      queue.push({ tile: neighbour, length: next.length + 1 });
    }
  }
  return null;
}
