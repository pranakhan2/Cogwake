// The finished-land guarantees about hand carts (see finishedLandGuarantees):
// a building the start of the game needs must stand somewhere the carts
// that will serve it can reach, over the real land, before any road.
//
// - The home depot's carts reach a site for each of the first buildings
//   (`firstSitesInDepotCartReach`: a lumber camp, a farm and a quarry).
// - On each island, some harbour site facing the island it trades with
//   (`harbourFacesIsland`) has carts that reach a site for every building
//   the island's settings name in
//   `buildingsWithinHarbourCartReach` (the iron mine on the iron island, the
//   smelter at home). On the large islands the ore could otherwise lie
//   entirely out of a harbour's reach.

import type { BuildingKind, GameData } from '../../game-data';
import { createEmptyRoadNetwork } from '../roads/roadState';
import { buildTravelGrid, indexOfTile, stepSeconds, type TravelGrid } from '../roads/travelGrid';
import { secondsTo, travelReachFrom } from '../roads/travelSearch';
import type { FinishedLand } from './finishedLandGuarantees';
import { harbourSitesFacing } from './harbourSites';
import { allCoordinatesOf, allNeighboursOf, edgeNeighboursOf, tileAt } from './tileMap';
import type { Island, TileCoordinate, TileMap } from './worldState';

/**
 * Some tile where the building could stand is reached by the depot's carts,
 * with `firstSitesMarginSeconds` to spare, so a building or two on the way
 * does not put the first sites out of reach.
 */
export function depotCartsReachSiteFor(land: FinishedLand, data: GameData, kind: BuildingKind): boolean {
  const grid = travelGridFor(land, land.homeIslandId);
  const rangeSeconds = data.roads.carts.rangeSeconds - data.worldGeneration.firstSitesMarginSeconds;
  return cartsReachOneOf(land.map, data, grid, land.homeDepotTile, sitesFor(land.map, data, grid, kind), rangeSeconds);
}

/** Some harbour site facing the island this one trades with reaches a site for each building its settings name. */
export function harbourCartsReachNeededSites(land: FinishedLand, data: GameData, island: Island): boolean {
  const settings = data.worldGeneration.islands.find((candidate) => candidate.role === island.role);
  const needed = settings?.buildingsWithinHarbourCartReach ?? [];
  const partner = Object.values(land.islands).find((other) => other.role === settings?.harbourFacesIsland);
  if (needed.length === 0 || partner === undefined) {
    return true;
  }
  const grid = travelGridFor(land, island.id);
  const islandTiles = allCoordinatesOf(land.map).filter((tile) => tileAt(land.map, tile)?.islandId === island.id);
  const terrainAt = (tile: TileCoordinate) => tileAt(land.map, tile)?.terrain ?? 'ocean';
  const sitesByNeed = needed.map((kind) => sitesFor(land.map, data, grid, kind));
  return harbourSitesFacing(land.map, islandTiles, island.centreTile, partner.centreTile, terrainAt)
    .filter((harbour) => couldStandOn(land.map, data, 'harbour', harbour))
    .some((harbour) => sitesByNeed.every((sites) => cartsReachOneOf(land.map, data, grid, harbour, sites, data.roads.carts.rangeSeconds)));
}

/** The terrain rules of placing a building, without anything placed yet. */
export function couldStandOn(map: TileMap, data: GameData, kind: BuildingKind, site: TileCoordinate): boolean {
  const definition = data.buildings[kind];
  const tile = tileAt(map, site);
  if (tile === null || tile.islandId === null || tile.buildingId !== null) {
    return false;
  }
  if (!data.terrain[tile.terrain].isBuildable || !definition.allowedTerrain.includes(tile.terrain)) {
    return false;
  }
  const required = definition.mustBeOnOrNextTo;
  return required === null || [site, ...allNeighboursOf(map, site)].some((nearby) => tileAt(map, nearby)?.terrain === required);
}

function travelGridFor(land: FinishedLand, islandId: string): TravelGrid {
  return buildTravelGrid({ map: land.map, heights: land.heights, roads: createEmptyRoadNetwork(), railway: null }, islandId);
}

/** Every tile of the grid's island where the building could stand; worked out once, however many harbours are tried. */
function sitesFor(map: TileMap, data: GameData, grid: TravelGrid, kind: BuildingKind): TileCoordinate[] {
  return allCoordinatesOf(map).filter((site) => {
    const siteIndex = indexOfTile(grid, site);
    return siteIndex !== null && grid.cells[siteIndex] === 'ground' && couldStandOn(map, data, kind, site);
  });
}

/** Carts from `from` reach one of the sites within `rangeSeconds`, entering it across an edge as carts do. */
function cartsReachOneOf(map: TileMap, data: GameData, grid: TravelGrid, from: TileCoordinate, sites: readonly TileCoordinate[], rangeSeconds: number): boolean {
  const { pace } = data.roads.carts;
  const reach = travelReachFrom(grid, from, pace, rangeSeconds);
  return sites.some((site) => {
    const siteIndex = indexOfTile(grid, site);
    return siteIndex !== null && edgeNeighboursOf(map, site).some((neighbour) => {
      const neighbourIndex = indexOfTile(grid, neighbour);
      const toNeighbour = secondsTo(reach, neighbour);
      const lastStep = neighbourIndex === null ? null : stepSeconds(grid, pace, neighbourIndex, siteIndex);
      return toNeighbour !== null && lastStep !== null && toNeighbour + lastStep <= rangeSeconds;
    });
  });
}
