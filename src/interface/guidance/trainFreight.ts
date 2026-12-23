// Goods for the trains to carry. A producer whose goods a storehouse's carts
// fetch directly gives a train nothing to do. One that only stations' carts
// reach sends everything by rail, as long as the trains have somewhere to
// take it: goods left on a platform go to the next station a storehouse's
// carts reach. The guidance keeps at least one of those going while a goal
// counts train deliveries.

import type { GameData } from '../../game-data';
import { chebyshevDistanceTiles, stationTilesOnceLaid, type Building, type GameState, type TileCoordinate } from '../../simulation';
import { collectingHubs, storehousesServing } from '../queries/cartService';
import { guidanceText } from '../text';
import { buildOrSaveUp, step, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { homeLoopPlanOf } from './homeLoopPlan';
import { acceptableSites, hasLandToWork, tileKeyOf } from './buildingSites';
import { homeIslandId, railwayOn, stationsOn, storehousesOf, trainCountOn } from './islandFacts';
import { keptClearTileKeys } from './keptClear';
import { adviceToDrawTrack, adviceToPlaceStation, adviceWhileWorksUnderWay, worksUnderWay } from './railwaySteps';
import { rememberedWhileGroundStands } from './rememberedSearches';
import { sideLoopOffTheTrack } from './sideLoopsOffTheTrack';
import { suggestedSites } from './siteSuggestions';
import { openStationTiles } from './stationSites';
import { isBeyondCartReach, isInCartReach } from './travelReach';

/** Home producers collected only by stations whose goods go on by train: nothing else takes their goods away. */
export function trainOnlyProducers(state: GameState, data: GameData): Building[] {
  return Object.values(state.buildings).filter((producer) => {
    if (producer.islandId !== homeIslandId || producer.production === null) {
      return false;
    }
    const hubs = collectingHubs(state, data, producer);
    return hubs.length > 0 && hubs.every((entry) => entry.hub.role === 'station' && sendsGoodsByTrain(state, data, entry.hub.id));
  });
}

/**
 * A train runs and another station on the line has storehouse carts, so
 * goods travel between this station and the island's stores: its goods go
 * on by train, and food for cottages by its platform comes in by train.
 */
export function isLinkedToStoresByTrain(state: GameState, data: GameData, stationId: string): boolean {
  return trainCountOn(state, homeIslandId) > 0 && sendsGoodsByTrain(state, data, stationId);
}

/**
 * No storehouse's carts reach this station, and another station on the line
 * has storehouse carts, so the trains carry this station's goods there. (A
 * station with a storehouse in reach sends its goods there by cart instead.)
 */
function sendsGoodsByTrain(state: GameState, data: GameData, stationId: string): boolean {
  return (
    storehousesServing(state, data, stationId).length === 0 &&
    stationsOn(state, homeIslandId).some((other) => other.id !== stationId && storehousesServing(state, data, other.id).length > 0)
  );
}

/** A lumber camp or quarry in the station's cart reach and beyond the other hubs': goods only a train can carry. */
function adviceToBuildForTheTrain(state: GameState, data: GameData, stationId: string, beyondHubIds: readonly string[]): Advice | null {
  const kinds = homeLoopPlanOf(state, data)?.distantProducerKinds ?? ['lumberCamp', 'quarry'];
  const actions = kinds.map(
    (kind): BuildAction => ({ kind: 'build', buildingKind: kind, islandId: homeIslandId, purpose: { kind: 'collectedOnlyBy', hubId: stationId, beyondHubIds } }),
  );
  const action = actions.find((candidate) => suggestedSites(state, data, candidate).length > 0);
  if (action === undefined) {
    return null;
  }
  return buildOrSaveUp(state, data, step('buildProducerForRailway', guidanceText.buildProducerForRailway(data.buildings[action.buildingKind].displayName), action));
}

/**
 * With nothing out of the storehouses' reach for the trains to fetch: a
 * station by the stores if none is in their carts' reach, then a producer where only one station's carts reach, trying the stations
 * farthest from the storehouses first; where no station has such a site
 * (roads or buildings have taken them), another station on the loop where
 * one would. Null while some producer already sends its goods by train, or
 * nowhere on the line has such a site.
 */
export function adviceToGiveTheTrainsWork(state: GameState, data: GameData): Advice | null {
  if (trainOnlyProducers(state, data).length > 0) {
    return null;
  }
  const linkToTheStores = adviceToLinkTheStores(state, data);
  if (linkToTheStores !== null) {
    return linkToTheStores;
  }
  const storehouses = storehousesOf(state, data, homeIslandId);
  const nearestStorehouse = (tile: TileCoordinate) => Math.min(...storehouses.map((storehouse) => Math.hypot(storehouse.tile.column - tile.column, storehouse.tile.row - tile.row)));
  const sending = stationsOn(state, homeIslandId).filter((station) => sendsGoodsByTrain(state, data, station.id));
  const stations = [...sending].sort((first, second) => nearestStorehouse(second.tile) - nearestStorehouse(first.tile));
  for (const station of stations) {
    const advice = adviceToBuildForTheTrain(state, data, station.id, storehouses.map((storehouse) => storehouse.id));
    if (advice !== null) {
      return advice;
    }
  }
  return adviceToPlaceStationForTrainWork(state, data);
}

/**
 * Where no station is in a storehouse's cart reach, trains have nowhere to
 * take goods: a station that is, nearest a storehouse. Null once one stands,
 * or where the track passes no such place.
 */
export function adviceToLinkTheStores(state: GameState, data: GameData): Advice | null {
  const railway = railwayOn(state, homeIslandId);
  const stations = stationsOn(state, homeIslandId);
  if (railway === null || worksUnderWay(state, homeIslandId, ['station']).length > 0 || stations.some((station) => storehousesServing(state, data, station.id).length > 0)) {
    return null;
  }
  const storehouseTiles = storehousesOf(state, data, homeIslandId).map((storehouse) => storehouse.tile);
  const distanceToStores = (tile: TileCoordinate) => Math.min(...storehouseTiles.map((storehouse) => chebyshevDistanceTiles(storehouse, tile)));
  const servesTheStores = (tile: TileCoordinate) => storehouseTiles.some((storehouse) => isInCartReach(state, data, tile, storehouse));
  const tile = openStationTiles(railway, data)
    .sort((first, second) => distanceToStores(first) - distanceToStores(second))
    .find(servesTheStores);
  return tile === undefined ? null : adviceToPlaceStation(state, data, tile, guidanceText.placeStationByTheStores);
}

/** A side loop for train work may reach this far out from the track: on a large island the stores' carts reach a long way. */
const farthestSideLoopForTrainWorkTiles = 12;

/**
 * A station beyond every storehouse's reach, by (not beside) a producer
 * site no storehouse reaches: the farthest from the storehouses first. Where the
 * track has no such place, a side loop out to one, then the station on it.
 */
function adviceToPlaceStationForTrainWork(state: GameState, data: GameData): Advice | null {
  const railway = railwayOn(state, homeIslandId);
  if (railway === null) {
    return null;
  }
  const sideLoopWorks = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, homeIslandId, ['track']), 'waitForBranch', guidanceText.waitForBranch);
  if (sideLoopWorks !== null) {
    return sideLoopWorks;
  }
  const storehouseTiles = storehousesOf(state, data, homeIslandId).map((storehouse) => storehouse.tile);
  const kinds = homeLoopPlanOf(state, data)?.distantProducerKinds ?? ['lumberCamp', 'quarry'];
  // Only sites the card would go on to suggest, or it would ask for one station after another and nothing by them.
  const keptClear = keptClearTileKeys(state, data);
  const trainOnlySites = kinds
    .flatMap((kind) => acceptableSites(state, data, kind, homeIslandId).filter((site) => hasLandToWork(state, data, kind, homeIslandId, site)))
    .filter((site) => !keptClear.has(tileKeyOf(site)))
    .filter((site) => storehouseTiles.every((storehouse) => isBeyondCartReach(state, data, storehouse, site)));
  const isBeyondTheStores = (tile: TileCoordinate) => storehouseTiles.every((storehouse) => isBeyondCartReach(state, data, storehouse, tile));
  const servesATrainOnlySite = (tile: TileCoordinate) => isBeyondTheStores(tile) && trainOnlySites.some((site) => chebyshevDistanceTiles(tile, site) > 1 && isInCartReach(state, data, tile, site));
  const nearestStorehouse = (tile: TileCoordinate) => Math.min(...storehouseTiles.map((storehouse) => Math.hypot(storehouse.column - tile.column, storehouse.row - tile.row)));
  const tiles = openStationTiles(railway, data).sort((first, second) => nearestStorehouse(second) - nearestStorehouse(first));
  const tile = tiles.find(servesATrainOnlySite);
  if (tile !== undefined) {
    return adviceToPlaceStation(state, data, tile, guidanceText.placeStationForTrainWork);
  }
  const trackTiles = Object.values(railway.track).map((trackTile) => trackTile.tile);
  const distanceToTrack = (site: TileCoordinate) => Math.min(...trackTiles.map((trackTile) => chebyshevDistanceTiles(trackTile, site)));
  const [nearestSite] = [...trainOnlySites].sort((first, second) => distanceToTrack(first) - distanceToTrack(second));
  const sideLoop =
    nearestSite === undefined
      ? null
      : rememberedWhileGroundStands(state, 'trainWork', () =>
          sideLoopOffTheTrack(state, data, trackTiles, nearestSite, isBeyondTheStores, (plan) => stationTilesOnceLaid(state, data, plan).some(servesATrainOnlySite), farthestSideLoopForTrainWorkTiles),
        );
  return sideLoop === null ? null : adviceToDrawTrack(state, data, 'laySideLoopForStation', guidanceText.laySideLoopForTrainWork, sideLoop.plan, sideLoop.towards);
}
