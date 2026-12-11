// What world generation promises about the finished land: the map after its
// waterways are carved and scraps dropped, with heights and the home depot's
// site chosen. A world that misses any promise is generated again from a
// derived seed (see generateWorld).
//
// - Each island keeps its minimum of every terrain and its harbour sites
//   facing the other island, even after the river took its share.
// - A good start: the home depot's carts reach, over the real land, a site
//   for a lumber camp and a site for a farm, so the first wood and food come
//   in before there is any railway or road.
// - The loop guarantee: on every island a loop of track can be built, under
//   every track rule, that passes near the places a railway there must
//   serve (see loopSitesFor). The scripted player plans its railway with it.

import type { BuildingKind, GameData, IslandGenerationSettings } from '../../game-data';
import type { IslandId } from '../entityIds';
import { findLoopNearSites, type SurveySite } from '../railway/loopSurvey';
import { createEmptyRoadNetwork } from '../roads/roadState';
import { buildTravelGrid, indexOfTile, stepSeconds } from '../roads/travelGrid';
import { secondsTo, travelReachFrom } from '../roads/travelSearch';
import type { HeightField } from '../terrain/heightField';
import { harbourSitesFacing } from './harbourSites';
import { allCoordinatesOf, allNeighboursOf, edgeNeighboursOf, tileAt } from './tileMap';
import type { Island, TileCoordinate, TileMap } from './worldState';

export interface FinishedLand {
  readonly map: TileMap;
  readonly heights: HeightField;
  readonly islands: Readonly<Record<IslandId, Island>>;
  readonly homeIslandId: IslandId;
  readonly homeDepotTile: TileCoordinate;
}

/** Marks the depot's site on the copy of the map the checks use, so track and carts go round it. */
const depotSiteMarker = 'home-depot-site';

export function meetsFinishedLandGuarantees(land: FinishedLand, data: GameData): boolean {
  const map = withDepotSite(land.map, land.homeDepotTile);
  const marked: FinishedLand = { ...land, map };
  const islandSettings = data.worldGeneration.islands;
  return (
    Object.values(land.islands).every((island) => keepsMinimumTerrain(map, island, islandSettings)) &&
    Object.values(land.islands).every((island) => keepsHarbourSites(map, island, land.islands, islandSettings)) &&
    depotCartsReachSiteFor(marked, data, 'lumberCamp') &&
    depotCartsReachSiteFor(marked, data, 'farm') &&
    Object.values(land.islands).every(
      (island) => findLoopNearSites({ map, heights: land.heights }, island.id, loopSitesFor(marked, island.id, data), data.railway) !== null,
    )
  );
}

/**
 * The places a loop on the island must pass near: every terrain the island
 * grows patches of; on the home island the depot; on any other island a
 * harbour site facing the home island, where its foothold will land.
 */
export function loopSitesFor(land: FinishedLand, islandId: IslandId, data: GameData): SurveySite[] {
  const island = land.islands[islandId];
  const settings = data.worldGeneration.islands.find((candidate) => candidate.role === island?.role);
  if (island === undefined || settings === undefined) {
    return [];
  }
  const islandTiles = allCoordinatesOf(land.map).filter((tile) => tileAt(land.map, tile)?.islandId === islandId);
  const terrainSites = settings.terrainPatches.map((patch) => ({
    name: patch.terrain,
    tiles: islandTiles.filter((tile) => tileAt(land.map, tile)?.terrain === patch.terrain),
  }));
  if (islandId === land.homeIslandId) {
    return [{ name: 'depot', tiles: [land.homeDepotTile] }, ...terrainSites];
  }
  const homeCentre = land.islands[land.homeIslandId]?.centreTile ?? island.centreTile;
  const terrainAt = (tile: TileCoordinate) => tileAt(land.map, tile)?.terrain ?? 'ocean';
  return [...terrainSites, { name: 'harbour site facing home', tiles: harbourSitesFacing(land.map, islandTiles, island.centreTile, homeCentre, terrainAt) }];
}

function withDepotSite(map: TileMap, depotTile: TileCoordinate): TileMap {
  const tiles = map.tiles.map((tile, index) =>
    index === depotTile.row * map.widthTiles + depotTile.column ? { ...tile, buildingId: tile.buildingId ?? depotSiteMarker } : tile,
  );
  return { widthTiles: map.widthTiles, heightTiles: map.heightTiles, tiles };
}

function settingsOf(island: Island, islandSettings: readonly IslandGenerationSettings[]): IslandGenerationSettings | undefined {
  return islandSettings.find((settings) => settings.role === island.role);
}

function keepsMinimumTerrain(map: TileMap, island: Island, islandSettings: readonly IslandGenerationSettings[]): boolean {
  const settings = settingsOf(island, islandSettings);
  if (settings === undefined) {
    return true;
  }
  return settings.terrainPatches.every(
    (patch) => map.tiles.filter((tile) => tile.islandId === island.id && tile.terrain === patch.terrain).length >= patch.minimumTiles,
  );
}

function keepsHarbourSites(
  map: TileMap,
  island: Island,
  islands: Readonly<Record<IslandId, Island>>,
  islandSettings: readonly IslandGenerationSettings[],
): boolean {
  const settings = settingsOf(island, islandSettings);
  const islandTiles = allCoordinatesOf(map).filter((tile) => tileAt(map, tile)?.islandId === island.id);
  const terrainAt = (tile: TileCoordinate) => tileAt(map, tile)?.terrain ?? 'ocean';
  return Object.values(islands)
    .filter((other) => other.id !== island.id)
    .every(
      (other) =>
        harbourSitesFacing(map, islandTiles, island.centreTile, other.centreTile, terrainAt).length >=
        (settings?.minimumHarbourSitesFacingOtherIsland ?? 0),
    );
}

/** Some tile where the building could stand is reached by the depot's carts, entering it across an edge as carts do. */
function depotCartsReachSiteFor(land: FinishedLand, data: GameData, kind: BuildingKind): boolean {
  const grid = buildTravelGrid({ map: land.map, heights: land.heights, roads: createEmptyRoadNetwork(), railway: null }, land.homeIslandId);
  const { pace, rangeSeconds } = data.roads.carts;
  const reach = travelReachFrom(grid, land.homeDepotTile, pace, rangeSeconds);
  return allCoordinatesOf(land.map).some((site) => {
    const siteIndex = indexOfTile(grid, site);
    if (siteIndex === null || grid.cells[siteIndex] !== 'ground' || !couldStandOn(land.map, data, kind, site)) {
      return false;
    }
    return edgeNeighboursOf(land.map, site).some((neighbour) => {
      const neighbourIndex = indexOfTile(grid, neighbour);
      const toNeighbour = secondsTo(reach, neighbour);
      const lastStep = neighbourIndex === null ? null : stepSeconds(grid, pace, neighbourIndex, siteIndex);
      return toNeighbour !== null && lastStep !== null && toNeighbour + lastStep <= rangeSeconds;
    });
  });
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
