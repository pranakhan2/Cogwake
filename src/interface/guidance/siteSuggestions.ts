// Where a building the guidance suggests should stand. The build action
// brings the camera to the best site, so the player sees where to tap; the
// highlighted tiles still show every other place the building may go.
//
// Sites are those the simulation would accept (or accept once the island
// can pay). Among the sites that serve the purpose, those with few
// neighbours come first, so track still has room to pass.

import type { BuildingKind, GameData } from '../../game-data';
import {
  allNeighboursOf,
  chebyshevDistanceTiles,
  findPlacementRefusal,
  tileAt,
  walkingDistanceTo,
  walkingReachFrom,
  type Building,
  type GameState,
  type IslandId,
  type TileCoordinate,
} from '../../simulation';
import type { GuidanceAction } from './adviceTypes';

type BuildAction = Extract<GuidanceAction, { kind: 'build' }>;
type ServingPurpose = Extract<BuildAction['purpose'], { kind: 'serving' }>;

/** A short walk keeps this many tiles in hand, for paths that bend round a corner of coast. */
const spareWalkingTiles = 1;
/** A producer for the first railway lies just beyond a storehouse's reach, not across the island. */
const tilesBeyondReachToLook = 5;

/** Acceptable sites for the suggested building, best first; empty if none serves the purpose. */
export function suggestedSites(state: GameState, data: GameData, action: BuildAction): TileCoordinate[] {
  const sites = acceptableSites(state, data, action.buildingKind, action.islandId);
  const purpose = action.purpose;
  switch (purpose.kind) {
    case 'collectedBy':
      return sitesInReachOfAll(state, data, sites, purpose.serverIds);
    case 'serving':
      return sitesServing(state, data, sites, action.buildingKind, purpose);
    case 'withinWalkOf':
      return sitesWithinWalkOfAll(state, data, sites, action.islandId, purpose.buildingIds);
    case 'beyondReachOf':
      return sitesJustBeyondReachOf(state, data, sites, purpose.storehouseId);
    case 'nearTile':
      return roomiestFirst(state, nearestFirst(sites, purpose.tile));
  }
}

/** Where the simulation would let the building stand, leaving aside whether the island can pay yet. */
function acceptableSites(state: GameState, data: GameData, kind: BuildingKind, islandId: IslandId): TileCoordinate[] {
  const sites: TileCoordinate[] = [];
  for (let row = 0; row < state.map.heightTiles; row += 1) {
    for (let column = 0; column < state.map.widthTiles; column += 1) {
      const tile = { column, row };
      if (tileAt(state.map, tile)?.islandId !== islandId) {
        continue;
      }
      const refusal = findPlacementRefusal(state, data, kind, tile);
      if (refusal === null || refusal.reason === 'cannotAfford') {
        sites.push(tile);
      }
    }
  }
  return sites;
}

function sitesInReachOfAll(state: GameState, data: GameData, sites: TileCoordinate[], serverIds: readonly string[]): TileCoordinate[] {
  const servers = serverIds
    .map((serverId) => state.buildings[serverId])
    .filter((server): server is Building => server !== undefined);
  const [nearestServer] = servers;
  if (nearestServer === undefined) {
    return [];
  }
  const isInReachOfAll = (site: TileCoordinate) =>
    servers.every((server) => chebyshevDistanceTiles(site, server.tile) <= (data.buildings[server.kind].catchmentRadiusTiles ?? -1));
  return roomiestFirst(state, nearestFirst(sites.filter(isInReachOfAll), nearestServer.tile));
}

function sitesServing(
  state: GameState,
  data: GameData,
  sites: TileCoordinate[],
  serverKind: BuildingKind,
  purpose: ServingPurpose,
): TileCoordinate[] {
  const served = state.buildings[purpose.servedId];
  const otherEnd = state.buildings[purpose.otherEndId];
  const radius = data.buildings[serverKind].catchmentRadiusTiles;
  if (served === undefined || radius === null) {
    return [];
  }
  const reaches = (site: TileCoordinate, building: Building) => chebyshevDistanceTiles(site, building.tile) <= radius;
  const serving = roomiestFirst(state, nearestFirst(sites.filter((site) => reaches(site, served)), purpose.towards));
  if (otherEnd === undefined) {
    return serving;
  }
  return [...serving.filter((site) => !reaches(site, otherEnd)), ...serving.filter((site) => reaches(site, otherEnd))];
}

/** Near all of the buildings if anywhere is; otherwise near the first, which matters most (the workplace). */
function sitesWithinWalkOfAll(
  state: GameState,
  data: GameData,
  sites: TileCoordinate[],
  islandId: IslandId,
  buildingIds: readonly string[],
): TileCoordinate[] {
  const nearAll = sitesWithinWalkOf(state, data, sites, islandId, buildingIds);
  return nearAll.length > 0 ? nearAll : sitesWithinWalkOf(state, data, sites, islandId, buildingIds.slice(0, 1));
}

function sitesWithinWalkOf(
  state: GameState,
  data: GameData,
  sites: TileCoordinate[],
  islandId: IslandId,
  buildingIds: readonly string[],
): TileCoordinate[] {
  const shortWalkTiles = data.workers.walkingRangeTiles - spareWalkingTiles;
  const buildings = buildingIds
    .map((buildingId) => state.buildings[buildingId])
    .filter((building): building is Building => building !== undefined);
  const reaches = buildings.map((building) => walkingReachFrom(state, islandId, building.tile, shortWalkTiles));
  const totalWalk = (site: TileCoordinate): number | null => {
    let total = 0;
    for (const reach of reaches) {
      const distance = walkingDistanceTo(reach, site);
      if (distance === null) {
        return null;
      }
      total += distance;
    }
    return total;
  };
  const walkable = sites
    .map((site) => ({ site, walk: totalWalk(site) }))
    .filter((candidate): candidate is { site: TileCoordinate; walk: number } => candidate.walk !== null)
    .sort((first, second) => first.walk - second.walk)
    .map((candidate) => candidate.site);
  return roomiestFirst(state, walkable);
}

function sitesJustBeyondReachOf(
  state: GameState,
  data: GameData,
  sites: TileCoordinate[],
  storehouseId: string,
): TileCoordinate[] {
  const storehouse = state.buildings[storehouseId];
  const radius = storehouse === undefined ? null : data.buildings[storehouse.kind].catchmentRadiusTiles;
  if (storehouse === undefined || radius === null) {
    return [];
  }
  const justBeyond = sites.filter((site) => {
    const distance = chebyshevDistanceTiles(site, storehouse.tile);
    return distance > radius && distance <= radius + tilesBeyondReachToLook;
  });
  return roomiestFirst(state, nearestFirst(justBeyond, storehouse.tile));
}

function nearestFirst(sites: readonly TileCoordinate[], target: TileCoordinate): TileCoordinate[] {
  const distance = (site: TileCoordinate) => Math.hypot(site.column - target.column, site.row - target.row);
  return [...sites].sort((first, second) => distance(first) - distance(second));
}

/**
 * Keeps the order, but moves sites hemmed in by buildings to the back: a
 * station boxed in by cottages leaves no way through for track.
 */
function roomiestFirst(state: GameState, sites: readonly TileCoordinate[]): TileCoordinate[] {
  const mostNeighbouringBuildingsForRoom = 1;
  const isCrowded = (site: TileCoordinate) =>
    allNeighboursOf(state.map, site).filter((neighbour) => (tileAt(state.map, neighbour)?.buildingId ?? null) !== null)
      .length > mostNeighbouringBuildingsForRoom;
  return [...sites.filter((site) => !isCrowded(site)), ...sites.filter(isCrowded)];
}
