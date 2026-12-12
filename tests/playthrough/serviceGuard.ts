// What a careful player checks on the reach overlay before placing a
// building: that it does not cut anything off. A building is a place that
// carts and walkers go round, so one dropped in a gap can leave a cottage
// out of walking range of its food or its work, or a producer out of its
// hub's cart reach. The player passes over such sites, counting the
// stations they plan as already standing.

import { gameData } from '../../src/game-data';
import { type Building, secondsTo, type TileCoordinate, travelGridOf, type TravelReach, travelReachFrom } from '../../src/simulation';
import type { TravelPace } from '../../src/game-data/roads';
import { buildTravelGrid, type TravelGrid } from '../../src/simulation/roads/travelGrid';
import type { PlaythroughGame } from './playthroughGame';

/** The connections on the island that a new building must leave in place: from where, to where, at what pace and range. */
interface Connection {
  readonly from: TileCoordinate;
  readonly to: readonly TileCoordinate[];
  readonly pace: TravelPace;
  readonly rangeSeconds: number;
}

/**
 * A test for sites on the island: true if a building on the tile would leave
 * some cottage, producer or hub cut off from what it reaches now. The
 * reaches as they are now are searched once, for every site tested.
 */
export function cutOffTest(game: PlaythroughGame, islandId: string): (tile: TileCoordinate) => boolean {
  const before = gridWithPlacesAt(game, islandId, game.plannedStationTiles);
  const reached = connectionsOn(game, islandId).map((connection) => {
    const reach = travelReachFrom(before, connection.from, connection.pace, connection.rangeSeconds);
    return { connection, targets: connection.to.filter((target) => secondsTo(reach, target) !== null) };
  });
  return (tile) => {
    const after = gridWithPlacesAt(game, islandId, [...game.plannedStationTiles, tile]);
    return reached.some(({ connection, targets }) => {
      const stillWanted = targets.filter((target) => !sameTile(target, tile));
      if (stillWanted.length === 0 || sameTile(connection.from, tile)) {
        return false;
      }
      const reachAfter: TravelReach = travelReachFrom(after, connection.from, connection.pace, connection.rangeSeconds);
      return stillWanted.some((target) => secondsTo(reachAfter, target) === null);
    });
  };
}

function connectionsOn(game: PlaythroughGame, islandId: string): Connection[] {
  const buildings = Object.values(game.state.buildings).filter((building) => building.islandId === islandId);
  const hubTiles = [
    ...buildings.filter((building) => gameData.buildings[building.kind].isStorehouse).map((building) => building.tile),
    ...Object.values(game.state.railways[islandId]?.stations ?? {}).map((station) => station.tile),
  ];
  const carts = gameData.roads.carts;
  const hubConnections = hubTiles.map((hub) => ({
    from: hub,
    to: buildings.map((building) => building.tile),
    pace: carts.pace,
    rangeSeconds: carts.rangeSeconds,
  }));
  const cottageConnections = buildings
    .filter((building) => building.housing !== null)
    .map((cottage) => ({
      from: cottage.tile,
      to: [...hubTiles, ...workplaceTilesOf(game, cottage)],
      pace: gameData.roads.walkingPace,
      rangeSeconds: gameData.roads.walkingRangeSeconds,
    }));
  return [...hubConnections, ...cottageConnections];
}

function workplaceTilesOf(game: PlaythroughGame, cottage: Building): TileCoordinate[] {
  return (cottage.housing?.residentWorkerIds ?? [])
    .map((workerId) => game.state.workers[workerId]?.workplaceId ?? null)
    .map((workplaceId) => (workplaceId === null ? null : (game.state.buildings[workplaceId]?.tile ?? null)))
    .filter((tile): tile is TileCoordinate => tile !== null);
}

/** The island's travel grid with planned buildings standing on the tiles (track already there stays track). */
export function gridWithPlacesAt(game: PlaythroughGame, islandId: string, placeTiles: readonly TileCoordinate[]): TravelGrid {
  const map = game.state.map;
  const indexOf = (tile: TileCoordinate) => tile.row * map.widthTiles + tile.column;
  const placeIndices = new Set(placeTiles.map(indexOf));
  const tiles = map.tiles.map((mapTile, at) => (placeIndices.has(at) ? { ...mapTile, buildingId: mapTile.buildingId ?? 'planned-building' } : mapTile));
  const railway = game.state.railways[islandId] ?? null;
  return placeTiles.length === 0 ? travelGridOf(game.state, gameData, islandId) : buildTravelGrid({ map: { ...map, tiles }, heights: game.state.heights, roads: game.state.roads, railway }, islandId);
}

function sameTile(first: TileCoordinate, second: TileCoordinate): boolean {
  return first.column === second.column && first.row === second.row;
}
