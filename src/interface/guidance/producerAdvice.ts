// Advice about the buildings that make things happen: a producer whose goods
// come only by slow long haul (see longHaulAdvice), one whose goods no cart
// fetches at all (a road usually mends it, else a refund to build it
// nearer, if anywhere nearer is free) and a workplace nobody works at (a
// cottage nearby), and one that has worked out the land in its reach (a
// refund, so its hands go where there is work). Each names the building, so a tap brings the camera to
// it. A building still under construction is waited for, unless nobody
// will be free to work it when it is done, in which case a cottage can go
// up alongside it. Food is hungerAdvice's business.

import type { GameData } from '../../game-data';
import { isUnderConstruction, suggestRoadFor, whatHoldsSettlersBack, type Building, type GameState, type RoadSuggestion } from '../../simulation';
import { longHaulerOf } from '../queries/cartService';
import { roundedUpToFiveSeconds } from '../queries/construction';
import { buildingName } from '../queries/names';
import { populationFiguresOf, postsBeyondHands } from '../queries/population';
import { whyPostsAreEmpty } from '../queries/staffing';
import { guidanceText, resourceWords } from '../text';
import { buildOrSaveUp, problem, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import { adviceWhenSettlersCannotEat } from './hungerAdvice';
import { adviceForLongHaul } from './longHaulAdvice';
import { buildingsOfKind, hasWorkedOutItsLand, hasWorkersAssigned, isCollected, stationsOn, storehousesOf } from './islandFacts';
import { isRoadKeepingClear, roadGroundKeepingClear } from './keptClear';
import { adviceToLayRoad, adviceWhileWorksUnderWay, worksUnderWay } from './railwaySteps';
import { sitesWithinWalkOfAll, suggestedSites } from './siteSuggestions';
import { isLinkedToStoresByTrain } from './trainFreight';
import { isWithinCartRange, shortWalkSeconds } from './travelReach';

/**
 * What stops the producer from delivering, and its fix; null if it is
 * collected in a cart round and staffed (a long-hauled one hears how to
 * speed its goods up). A producer still being built has no workers yet, so
 * for one of those it is the wait for the crew, or a cottage to staff it.
 */
export function adviceForProducer(state: GameState, data: GameData, producer: Building): Advice | null {
  const longHauler = longHaulerOf(state, data, producer);
  if (!isCollected(state, data, producer) && longHauler === null) {
    return adviceToCollect(state, data, producer);
  }
  if (hasWorkersAssigned(producer) && hasWorkedOutItsLand(state, producer)) {
    const name = buildingName(state, data, producer.id);
    return problem('landWorkedOut', guidanceText.landWorkedOut(name, producedWords(data, producer)), { kind: 'demolish', buildingId: producer.id }, producer.id);
  }
  if (!hasWorkersAssigned(producer)) {
    return adviceToStaff(state, data, producer);
  }
  return longHauler === null ? null : adviceForLongHaul(state, data, producer, longHauler);
}

/**
 * No storehouse's carts reach the producer, nor a station's that a train
 * calls at: the road the game suggests, if one would bring it in; failing
 * that, knock it down for a full refund and build it nearer. While a road
 * is being laid, wait for it: it may be the one that brings it in.
 */
export function adviceToCollect(state: GameState, data: GameData, producer: Building): Advice {
  const roadWorks = adviceWhileWorksUnderWay(state, data, worksUnderWay(state, producer.islandId, ['road']), 'waitForRoadGoods', guidanceText.waitForRoad);
  if (roadWorks !== null) {
    return roadWorks;
  }
  const name = buildingName(state, data, producer.id);
  const goods = producedWords(data, producer);
  for (const road of roadsThatBringIn(state, data, producer.id)) {
    const advice = problem('goodsNotCollected', guidanceText.roadForGoods(name, goods), { kind: 'layRoad', drawnTiles: road.routeTiles }, producer.id);
    const laying = adviceToLayRoad(state, data, advice, road.routeTiles);
    if (laying !== null) {
      return laying;
    }
  }
  if (!hasABetterSite(state, data, producer)) {
    return problem('goodsNotCollected', guidanceText.nothingFetchesGoodsAnywhere(name, goods), null, producer.id);
  }
  return problem('goodsNotCollected', guidanceText.nothingFetchesGoods(name, goods), { kind: 'demolish', buildingId: producer.id }, producer.id);
}

/**
 * True if the producer could stand somewhere a hub's carts reach, if only
 * just. Knocking it down only to build it again where nothing reaches would
 * go round in circles.
 */
function hasABetterSite(state: GameState, data: GameData, producer: Building): boolean {
  const hubs = [...storehousesOf(state, data, producer.islandId), ...stationsOn(state, producer.islandId)];
  return hubs.some((hub) => {
    const build = (purpose: BuildAction['purpose']): BuildAction => ({ kind: 'build', buildingKind: producer.kind, islandId: producer.islandId, purpose });
    if (suggestedSites(state, data, build({ kind: 'collectedBy', hubIds: [hub.id] })).length > 0) {
      return true;
    }
    const [nearest] = suggestedSites(state, data, build({ kind: 'nearTile', tile: hub.tile }));
    return nearest !== undefined && isWithinCartRange(state, data, hub.tile, nearest);
  });
}

/** The roads the game suggests that would bring the place into reach: round the tiles kept clear for track first, then across them. */
export function roadsThatBringIn(state: GameState, data: GameData, placeId: string): RoadSuggestion[] {
  const suggestion = suggestRoadFor(state, data, placeId, roadGroundKeepingClear(state, data));
  return suggestion !== null && suggestion.bringsIntoRange && isRoadKeepingClear(state, data, suggestion.routeTiles) ? [suggestion] : [];
}

/**
 * A cottage within a short walk of the workplace (and of food, where it can
 * be). If one is already going up within walking range, or the workplace is
 * still being built and hands will be free for it, the advice is to wait.
 */
export function adviceToStaff(state: GameState, data: GameData, workplace: Building): Advice {
  const risingCottage = risingCottageWithinWalkOf(state, data, workplace);
  if (isUnderConstruction(workplace)) {
    const handsWillBeFree = postsBeyondHands(populationFiguresOf(state, data, workplace.islandId)) <= 0;
    if (risingCottage !== null || handsWillBeFree || crewCanStaff(data, workplace)) {
      return adviceWhileUnderConstruction(state, data, workplace);
    }
  } else if (risingCottage !== null) {
    return adviceWhileUnderConstruction(state, data, risingCottage);
  } else {
    const settlers = adviceOnSettlersFor(state, data, workplace);
    if (settlers !== null) {
      return settlers;
    }
  }
  const name = buildingName(state, data, workplace.id);
  const text = isUnderConstruction(workplace) ? guidanceText.staffWhileItRises(name) : staffingProblemText(state, data, workplace, name);
  return buildOrSaveUp(state, data, problem('nobodyWorksThere', text, cottageToStaff(state, data, workplace), workplace.id));
}

/**
 * A cottage within a short walk of the workplace and of somewhere its
 * residents can fetch food: a storehouse, or a platform the trains bring
 * food to. Food places are tried nearest the workplace first; where none
 * has a site near both, a site near the workplace alone.
 */
export function cottageToStaff(state: GameState, data: GameData, workplace: Building): BuildAction {
  const withFoodFrom = (placeIds: string[]): BuildAction => ({ kind: 'build', buildingKind: 'cottage', islandId: workplace.islandId, purpose: { kind: 'withinWalkOf', placeIds } });
  for (const foodPlaceId of foodPlaceIdsNearestFirst(state, data, workplace)) {
    const action = withFoodFrom([workplace.id, foodPlaceId]);
    if (sitesWithinWalkOfAll(state, data, action).length > 0) {
      return action;
    }
  }
  return withFoodFrom([workplace.id]);
}

/**
 * A finished cottage with spare beds within a walk of the workplace: wait
 * for the settlers coming to it, or, if nothing is in reach for them to eat,
 * the fix for that. Null if no such cottage stands, or settlers are held
 * back for want of beds or work (a cottage or workplace is then the step).
 */
function adviceOnSettlersFor(state: GameState, data: GameData, workplace: Building): Advice | null {
  const residentCount = data.buildings.cottage.housing?.residentCount ?? 0;
  const cottageWithSpareBeds = buildingsOfKind(state, workplace.islandId, 'cottage').find(
    (cottage) =>
      !isUnderConstruction(cottage) &&
      (cottage.housing?.residentWorkerIds.length ?? residentCount) < residentCount &&
      shortWalkSeconds(state, data, workplace.tile, cottage.tile) !== null,
  );
  if (cottageWithSpareBeds === undefined) {
    return null;
  }
  const holdUp = whatHoldsSettlersBack(state, data, workplace.islandId);
  if (holdUp === 'noFoodInReach') {
    return adviceWhenSettlersCannotEat(state, data, workplace.islandId);
  }
  if (holdUp !== null) {
    return null;
  }
  const secondsPerSettler = roundedUpToFiveSeconds(populationFiguresOf(state, data, workplace.islandId).secondsPerSettler);
  const text = guidanceText.waitForSettlers(buildingName(state, data, cottageWithSpareBeds.id), secondsPerSettler);
  return waiting('waitForSettlers', text, cottageWithSpareBeds.id);
}

function staffingProblemText(state: GameState, data: GameData, workplace: Building, name: string): string {
  const reason = whyPostsAreEmpty(state, data, workplace);
  if (reason === 'everyoneEmployed') {
    return guidanceText.everyoneBusy(name);
  }
  return reason === 'nobodyCanReach' ? guidanceText.nobodyCanReach(name) : guidanceText.needsWorkers(name);
}

/** Its builders stay on as its first workers, so a crew as big as its posts staffs it. */
function crewCanStaff(data: GameData, site: Building): boolean {
  return (site.construction?.builderWorkerIds.length ?? 0) >= data.buildings[site.kind].workerPosts;
}

/** A cottage under construction whose residents will be able to walk to the workplace. */
function risingCottageWithinWalkOf(state: GameState, data: GameData, workplace: Building): Building | null {
  return (
    buildingsOfKind(state, workplace.islandId, 'cottage').find(
      (cottage) => isUnderConstruction(cottage) && shortWalkSeconds(state, data, workplace.tile, cottage.tile) !== null,
    ) ?? null
  );
}

export function producedWords(data: GameData, producer: Building): string {
  const outputs = data.buildings[producer.kind].production?.outputs ?? {};
  const resource = data.resourceKinds.find((kind) => (outputs[kind] ?? 0) > 0) ?? 'wood';
  return resourceWords(data, resource);
}

/** Storehouses, and stations the trains bring food to, nearest the workplace first. */
function foodPlaceIdsNearestFirst(state: GameState, data: GameData, workplace: Building): string[] {
  const distance = (tile: { column: number; row: number }) => Math.hypot(tile.column - workplace.tile.column, tile.row - workplace.tile.row);
  const places = [
    ...storehousesOf(state, data, workplace.islandId),
    ...stationsOn(state, workplace.islandId).filter((station) => isLinkedToStoresByTrain(state, data, station.id)),
  ];
  return [...places].sort((first, second) => distance(first.tile) - distance(second.tile)).map((place) => place.id);
}
