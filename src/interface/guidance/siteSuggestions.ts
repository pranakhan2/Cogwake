// Where a building the guidance suggests should stand. The build action
// brings the camera to the best site, so the player sees where to tap; the
// highlighted tiles still show every other place the building may go.
//
// Sites are those the simulation would accept (or accept once the island
// can pay), off the tiles kept clear for track (see keptClear). Reach is
// judged in real cart and walking seconds (see travelReach), on the land as
// it is and as it will be once the planned loop is down. Among the sites
// that serve the purpose, those with land enough to work and few neighbours
// come first, the best few that would cut something off are left out (see
// siteSafety), and so is a home harbour site with no room for a smelter
// (see harbourRoom).

import type { GameData } from '../../game-data';
import {
  chebyshevDistanceTiles,
  cartViewOf,
  suggestRoad,
  tileAt,
  type CartPlace,
  type GameState,
  type TileCoordinate,
} from '../../simulation';
import type { GuidanceAction } from './adviceTypes';
import { acceptableSites, hasLandToWork, nearestFirst, roomiestFirst, soundLandFirst, tileKeyOf, tilesOfIsland } from './buildingSites';
import { isRoadKeepingClear, keptClearTileKeys, roadGroundKeepingClear } from './keptClear';
import { withRoomForASmelter } from './harbourRoom';
import { homeIslandId, mineKindFor, stationsOn, storehousesOf } from './islandFacts';
import { rememberedInThisLook } from './oneLook';
import { withoutSitesThatCutOff } from './siteSafety';
import { isBeyondCartReach, isInCartReach, isInCartReachOnlyByRoad, isReachableByCart, shortWalkSeconds } from './travelReach';

type BuildAction = Extract<GuidanceAction, { kind: 'build' }>;

/** A producer for a road stands no farther than this from the hub it is near, in tiles. */
const farthestRoadProducerTiles = 14;
/** Sites tried for a road, nearest first: each needs a road search. */
const roadSitesTried = 16;
/** Enough road-served sites to choose from. */
const roadSitesWanted = 4;
/** Ore farther than this from a harbour site is not worth measuring cart times to. */
const oreSearchTiles = 8;

/** Acceptable sites for the suggested building, best first; empty if none serves the purpose. */
export function suggestedSites(state: GameState, data: GameData, action: BuildAction): readonly TileCoordinate[] {
  const question = `sites/${action.buildingKind}/${action.islandId}/${JSON.stringify(action.purpose)}`;
  return rememberedInThisLook(state, data, question, () => searchForSites(state, data, action));
}

function searchForSites(state: GameState, data: GameData, action: BuildAction): TileCoordinate[] {
  // A producer on land with not even a batch left would stand idle: such sites are not suggested at all.
  const workable = sitesServingThePurpose(state, data, action).filter((site) => hasLandToWork(state, data, action.buildingKind, action.islandId, site));
  const served = soundLandFirst(state, data, action.buildingKind, action.islandId, workable);
  const safe = withoutSitesThatCutOff(state, data, served);
  return action.purpose.kind === 'nearTile' ? reachableFirst(state, data, action.purpose.tile, safe, served) : safe;
}

/**
 * Sites carts from the tile can get to at all come first, whatever else: a
 * building nothing can reach strands its goods. If no safe site is
 * reachable, a reachable one that hems something in beats one that is cut
 * off itself.
 */
function reachableFirst(state: GameState, data: GameData, tile: TileCoordinate, safe: readonly TileCoordinate[], all: readonly TileCoordinate[]): TileCoordinate[] {
  const isReachable = (site: TileCoordinate) => isReachableByCart(state, data, tile, site);
  const reachable = safe.filter(isReachable);
  return [...(reachable.length > 0 ? reachable : all.filter(isReachable)), ...safe.filter((site) => !isReachable(site))];
}

/** For a cottage: sites a short walk from every one of the places, with no falling back to the first alone. */
export function sitesWithinWalkOfAll(state: GameState, data: GameData, action: BuildAction): TileCoordinate[] {
  const purpose = action.purpose;
  return purpose.kind === 'withinWalkOf' ? walkableFrom(state, data, candidateSites(state, data, action), placeTiles(state, purpose.placeIds)) : [];
}

/** Sites the simulation would accept, off the tiles kept clear for track. */
function candidateSites(state: GameState, data: GameData, { buildingKind, islandId }: BuildAction): readonly TileCoordinate[] {
  return rememberedInThisLook(state, data, `candidates/${buildingKind}/${islandId}`, () => {
    const keptClear = keptClearTileKeys(state, data);
    return acceptableSites(state, data, buildingKind, islandId).filter((site) => !keptClear.has(tileKeyOf(site)));
  });
}

function sitesServingThePurpose(state: GameState, data: GameData, action: BuildAction): TileCoordinate[] {
  const sites = candidateSites(state, data, action);
  const purpose = action.purpose;
  switch (purpose.kind) {
    case 'collectedBy': {
      const hubs = placeTiles(state, purpose.hubIds);
      const servedNowAndLater = (hub: TileCoordinate, site: TileCoordinate) => isInCartReach(state, data, hub, site) && isInCartReach(state, data, hub, site, 'asPlanned');
      const served = nearestServed(state, sites.filter((site) => hubs.every((hub) => servedNowAndLater(hub, site))), hubs[0]);
      return isHomeHarbour(action) ? withRoomForASmelter(state, data, served, hubs) : served;
    }
    case 'collectedOnlyBy': {
      const [hub] = placeTiles(state, [purpose.hubId]);
      const others = placeTiles(state, purpose.beyondHubIds);
      const served = hub === undefined ? [] : sites.filter((site) => isInCartReach(state, data, hub, site) && others.every((other) => isBeyondCartReach(state, data, other, site)));
      return nearestServed(state, served, hub);
    }
    case 'whereARoadBringsItIn':
      return sitesARoadBringsIn(state, data, sites, action, placeTiles(state, purpose.hubIds));
    case 'servedByTheRoadOf': {
      const [producer] = placeTiles(state, [purpose.producerId]);
      return producer === undefined ? [] : nearestFirst(sites, purpose.near).filter((site) => isInCartReachOnlyByRoad(state, data, site, producer));
    }
    case 'withinWalkOf':
      return sitesWithinWalkOf(state, data, sites, placeTiles(state, purpose.placeIds));
    case 'nearTile':
      return roomiestFirst(state, nearestFirst(sites, purpose.tile));
    case 'besideOre':
      return harbourSitesBesideOre(state, data, sites);
  }
}

function isHomeHarbour(action: BuildAction): boolean {
  return action.buildingKind === 'harbour' && action.islandId === homeIslandId;
}

/** The tiles of buildings or railway stations, by id; ids that no longer exist are left out. */
export function placeTiles(state: GameState, placeIds: readonly string[]): TileCoordinate[] {
  return placeIds
    .map((placeId) => state.buildings[placeId]?.tile ?? Object.values(state.railways).map((railway) => railway.stations[placeId]?.tile).find((tile) => tile !== undefined))
    .filter((tile): tile is TileCoordinate => tile !== undefined);
}

function nearestServed(state: GameState, sites: readonly TileCoordinate[], target: TileCoordinate | undefined): TileCoordinate[] {
  return target === undefined ? [] : roomiestFirst(state, nearestFirst(sites, target));
}

/**
 * Near all of the places if anywhere is, otherwise near the first (the
 * workplace); never beside one, as carts and walkers go round a building.
 */
function sitesWithinWalkOf(state: GameState, data: GameData, sites: readonly TileCoordinate[], places: readonly TileCoordinate[]): TileCoordinate[] {
  const nearAll = walkableFrom(state, data, sites, places);
  return nearAll.length > 0 ? nearAll : walkableFrom(state, data, sites, places.slice(0, 1));
}

function walkableFrom(state: GameState, data: GameData, sites: readonly TileCoordinate[], places: readonly TileCoordinate[]): TileCoordinate[] {
  if (places.length === 0) {
    return [];
  }
  const totalWalk = (site: TileCoordinate): number | null => {
    let total = 0;
    for (const place of places) {
      const seconds = shortWalkSeconds(state, data, place, site);
      if (seconds === null || shortWalkSeconds(state, data, place, site, 'asPlanned') === null || chebyshevDistanceTiles(place, site) <= 1) {
        return null;
      }
      total += seconds;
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

/** Beyond every hub's reach, near one of the hubs, where the road the game would suggest brings the building in. */
function sitesARoadBringsIn(state: GameState, data: GameData, sites: readonly TileCoordinate[], action: BuildAction, hubs: readonly TileCoordinate[]): TileCoordinate[] {
  const allHubs = [...storehousesOf(state, data, action.islandId).map((storehouse) => storehouse.tile), ...stationsOn(state, action.islandId).map((station) => station.tile)];
  const nearestHubTiles = (site: TileCoordinate) => Math.min(...hubs.map((hub) => chebyshevDistanceTiles(site, hub)));
  const beyondReach = sites
    .filter((site) => nearestHubTiles(site) <= farthestRoadProducerTiles && allHubs.every((hub) => isBeyondCartReach(state, data, hub, site)))
    .sort((first, second) => nearestHubTiles(first) - nearestHubTiles(second));
  const roadGround = roadGroundKeepingClear(state, data);
  const view = cartViewOf(state, data);
  const helped: TileCoordinate[] = [];
  for (const site of beyondReach.slice(0, roadSitesTried)) {
    if (helped.length >= roadSitesWanted) {
      break;
    }
    const suggestion = suggestRoad(view, roadGround, plannedProducer(data, action, site), data.roads);
    if (suggestion !== null && suggestion.bringsIntoRange && isRoadKeepingClear(state, data, suggestion.routeTiles)) {
      helped.push(site);
    }
  }
  return helped;
}

/** The building as carts would see it once it stands on the site, for asking where a road would help. */
function plannedProducer(data: GameData, action: BuildAction, site: TileCoordinate): CartPlace {
  const definition = data.buildings[action.buildingKind];
  const outputs = definition.production?.outputs ?? {};
  return {
    id: `planned-${action.buildingKind}`,
    islandId: action.islandId,
    tile: site,
    role: 'workplace',
    storage: {},
    capacityPerResource: definition.storageCapacityPerResource,
    offers: data.resourceKinds.filter((resource) => (outputs[resource] ?? 0) > 0),
    wants: {},
    hasTrainService: false,
  };
}

/** Harbour sites with the most ore deposit in their carts' reach, so the mine can stand beside them. */
function harbourSitesBesideOre(state: GameState, data: GameData, sites: readonly TileCoordinate[]): TileCoordinate[] {
  const islandId = sites[0] === undefined ? null : (tileAt(state.map, sites[0])?.islandId ?? null);
  const mine = islandId === null ? null : mineKindFor(islandId);
  const deposits = mine === null ? [] : data.buildings[mine].allowedTerrain;
  const oreTiles = (islandId === null ? [] : tilesOfIsland(state, islandId)).filter((tile) => deposits.includes(tileAt(state.map, tile)?.terrain ?? 'ocean'));
  const oreInReach = new Map(
    sites.map((site) => [tileKeyOf(site), oreTiles.filter((ore) => chebyshevDistanceTiles(site, ore) <= oreSearchTiles && isInCartReach(state, data, site, ore)).length]),
  );
  const countOf = (site: TileCoordinate) => oreInReach.get(tileKeyOf(site)) ?? 0;
  return sites.filter((site) => countOf(site) > 0).sort((first, second) => countOf(second) - countOf(first));
}
