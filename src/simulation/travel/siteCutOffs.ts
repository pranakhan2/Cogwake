// Whether a building on a site would cut something off. A building is a
// place that carts and walkers go round, so one dropped in a gap can leave a
// cottage out of walking range of its food or its work, or a building out
// of its hub's cart reach. The goal card and the scripted test player both
// pass over such sites. Planned places (stations about to go up, say) and
// planned track count as already there. Pure: reads the state, changes
// nothing.

import type { GameData, TravelPace } from '../../game-data';
import type { Building } from '../economy/buildingState';
import type { IslandId } from '../entityIds';
import type { GameState } from '../GameState';
import { buildTravelGrid, type TravelGrid } from '../roads/travelGrid';
import { secondsTo, travelReachFrom } from '../roads/travelSearch';
import type { TileCoordinate } from '../world/worldState';
import { travelGridOf } from './travelNetwork';

/** A connection on the island that a new building must leave in place. */
interface Connection {
  readonly from: TileCoordinate;
  readonly to: readonly TileCoordinate[];
  readonly pace: TravelPace;
  readonly rangeSeconds: number;
}

/**
 * A test for sites on the island: true if a building on the tile would leave
 * some cottage, building or hub cut off from what it reaches now. The
 * reaches as they are now are searched once, for every site tested.
 */
export function siteCutOffTest(
  state: GameState,
  data: GameData,
  islandId: IslandId,
  plannedPlaceTiles: readonly TileCoordinate[] = [],
  plannedTrackTiles: readonly TileCoordinate[] = [],
): (tile: TileCoordinate) => boolean {
  const before = withPlannedTrack(gridWithPlacesAt(state, data, islandId, plannedPlaceTiles), plannedTrackTiles);
  const reached = connectionsOn(state, data, islandId).map((connection) => {
    const reach = travelReachFrom(before, connection.from, connection.pace, connection.rangeSeconds);
    return { connection, targets: connection.to.filter((target) => secondsTo(reach, target) !== null) };
  });
  return (tile) => {
    const after = withPlannedTrack(gridWithPlacesAt(state, data, islandId, [...plannedPlaceTiles, tile]), plannedTrackTiles);
    return reached.some(({ connection, targets }) => {
      const stillWanted = targets.filter((target) => !sameTile(target, tile));
      if (stillWanted.length === 0 || sameTile(connection.from, tile)) {
        return false;
      }
      const reachAfter = travelReachFrom(after, connection.from, connection.pace, connection.rangeSeconds);
      return stillWanted.some((target) => secondsTo(reachAfter, target) === null);
    });
  };
}

/** The island's travel grid with planned buildings standing on the tiles (track already there stays track). */
export function gridWithPlacesAt(state: GameState, data: GameData, islandId: IslandId, placeTiles: readonly TileCoordinate[]): TravelGrid {
  if (placeTiles.length === 0) {
    return travelGridOf(state, data, islandId);
  }
  const map = state.map;
  const placeIndices = new Set(placeTiles.map((tile) => tile.row * map.widthTiles + tile.column));
  const tiles = map.tiles.map((mapTile, at) => (placeIndices.has(at) ? { ...mapTile, buildingId: mapTile.buildingId ?? 'planned-building' } : mapTile));
  const railway = state.railways[islandId] ?? null;
  return buildTravelGrid({ map: { ...map, tiles }, heights: state.heights, roads: state.roads, railway }, islandId);
}

/**
 * The grid with track on the planned tiles as well: carts may cross it but
 * not run along it, and nobody enters a building from it.
 */
export function withPlannedTrack(grid: TravelGrid, trackTiles: readonly TileCoordinate[]): TravelGrid {
  if (trackTiles.length === 0) {
    return grid;
  }
  const isTrack = [...grid.isTrack];
  for (const tile of trackTiles) {
    if (tile.column >= 0 && tile.row >= 0 && tile.column < grid.widthTiles && tile.row < grid.heightTiles) {
      isTrack[tile.row * grid.widthTiles + tile.column] = true;
    }
  }
  return { ...grid, isTrack };
}

function connectionsOn(state: GameState, data: GameData, islandId: IslandId): Connection[] {
  const buildings = Object.values(state.buildings).filter((building) => building.islandId === islandId);
  const hubTiles = [
    ...buildings.filter((building) => data.buildings[building.kind].isStorehouse).map((building) => building.tile),
    ...Object.values(state.railways[islandId]?.stations ?? {}).map((station) => station.tile),
  ];
  const hubConnections = hubTiles.map((hub) => ({
    from: hub,
    to: buildings.map((building) => building.tile),
    pace: data.roads.carts.pace,
    rangeSeconds: data.roads.carts.rangeSeconds,
  }));
  const cottageConnections = buildings
    .filter((building) => building.housing !== null)
    .map((cottage) => ({
      from: cottage.tile,
      to: [...hubTiles, ...workplaceTilesOf(state, cottage)],
      pace: data.roads.walkingPace,
      rangeSeconds: data.roads.walkingRangeSeconds,
    }));
  return [...hubConnections, ...cottageConnections];
}

function workplaceTilesOf(state: GameState, cottage: Building): TileCoordinate[] {
  return (cottage.housing?.residentWorkerIds ?? [])
    .map((workerId) => state.workers[workerId]?.workplaceId ?? null)
    .map((workplaceId) => (workplaceId === null ? null : (state.buildings[workplaceId]?.tile ?? null)))
    .filter((tile): tile is TileCoordinate => tile !== null);
}

function sameTile(first: TileCoordinate, second: TileCoordinate): boolean {
  return first.column === second.column && first.row === second.row;
}
