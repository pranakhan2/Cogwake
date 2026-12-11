// Advice about the buildings that make things happen: a producer whose goods
// nobody collects (link it by rail), a workplace nobody works at (a cottage
// nearby), a cottage too far from any food, an island out of food. Each
// names the building, so a tap brings the camera to it. A building still
// under construction is waited for, unless nobody will be free to work it
// when it is done, in which case a cottage can go up alongside it.

import type { GameData } from '../../game-data';
import {
  hasFoodInReach,
  isUnderConstruction,
  trainLinesStoppingAt,
  whatHoldsSettlersBack,
  walkingDistanceTo,
  walkingReachFrom,
  type Building,
  type GameState,
} from '../../simulation';
import { stationsCovering } from '../queries/catchment';
import { foodSourcesInReach } from '../queries/foodSupply';
import { buildingName } from '../queries/names';
import { roundedUpToFiveSeconds } from '../queries/construction';
import { populationFiguresOf, postsBeyondHands } from '../queries/population';
import { whyPostsAreEmpty } from '../queries/staffing';
import { guidanceText, populationText, resourceWords } from '../text';
import { buildOrSaveUp, problem, step, waiting, type AdviceWith, type BuildAction } from './adviceBuilders';
import { adviceToShipFoodTo, adviceToStockFoodAt } from './foodSupplyAdvice';
import type { Advice } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import {
  buildingsOfKind,
  hasWorkersAssigned,
  homeIslandId,
  isCollected,
  isHungryWithNoFoodInReach,
  isStationOnALine,
  storedOnIsland,
  storehousesOf,
  workingProducers,
} from './islandFacts';

/**
 * What stops the producer from delivering, and its fix; null if it is
 * collected and staffed. A producer still being built has no workers yet, so
 * for one of those it is the wait for the crew, or a cottage to staff it.
 */
export function adviceForProducer(state: GameState, data: GameData, producer: Building): Advice | null {
  if (!isCollected(state, data, producer)) {
    return adviceToLinkByRail(state, data, producer);
  }
  if (!hasWorkersAssigned(producer)) {
    return adviceToStaff(state, data, producer);
  }
  return null;
}

/** The steps to a railway between the building and a storehouse: a station at each end, then track. */
export function adviceToLinkByRail(state: GameState, data: GameData, target: Building): Advice | null {
  const storehouse = nearestOtherStorehouse(state, data, target);
  if (storehouse === null) {
    return null;
  }
  const targetName = buildingName(state, data, target.id);
  // A station that also reaches the storehouse would hand the goods over itself and leave the train idle.
  const reaches = (station: Building, building: Building) => stationsCovering(state, data, building).some((other) => other.id === station.id);
  const targetStation = preferStationsOnALine(
    state,
    stationsCovering(state, data, target).filter((station) => !reaches(station, storehouse)),
  )[0];
  if (targetStation === undefined) {
    const text =
      target.production !== null
        ? guidanceText.goodsNotCollected(targetName, producedWords(data, target), buildingName(state, data, storehouse.id))
        : guidanceText.stationBeside(targetName);
    return buildOrSaveUp(
      state,
      data,
      problemOrStep(target, text, {
        kind: 'build',
        buildingKind: 'station',
        islandId: target.islandId,
        purpose: { kind: 'serving', servedId: target.id, towards: storehouse.tile, otherEndId: storehouse.id },
      }),
    );
  }
  const storehouseStation = preferStationsOnALine(state, stationsCovering(state, data, storehouse)).find(
    (station) => station.id !== targetStation.id && !reaches(station, target),
  );
  if (storehouseStation === undefined) {
    return buildOrSaveUp(
      state,
      data,
      step(
        'buildStationAtStorehouse',
        guidanceText.stationAtStorehouse(buildingName(state, data, storehouse.id)),
        {
          kind: 'build',
          buildingKind: 'station',
          islandId: target.islandId,
          purpose: { kind: 'serving', servedId: storehouse.id, towards: targetStation.tile, otherEndId: target.id },
        },
        storehouse.id,
      ),
    );
  }
  if (areOnTheSameLine(state, targetStation, storehouseStation)) {
    return null;
  }
  // Track can only be laid once both stations stand.
  const risingStation = [targetStation, storehouseStation].find((station) => isUnderConstruction(station));
  if (risingStation !== undefined) {
    return adviceWhileUnderConstruction(state, data, risingStation);
  }
  const extendsALine = isEndOfALine(state, storehouseStation) && !isStationOnALine(state, targetStation);
  const [from, to] = extendsALine ? [storehouseStation, targetStation] : [targetStation, storehouseStation];
  return step(
    'connectStations',
    guidanceText.connectStations(buildingName(state, data, from.id), buildingName(state, data, to.id)),
    { kind: 'connectStations', fromStationId: from.id, toStationId: to.id },
    from.id,
  );
}

/** Producers get the "something is wrong" tone; a harbour that simply needs a station is the next step. */
function problemOrStep(target: Building, text: string, action: BuildAction): AdviceWith<BuildAction> {
  return target.production !== null
    ? problem('goodsNotCollected', text, action, target.id)
    : step('buildStationAtProducer', text, action, target.id);
}

/**
 * A cottage within a short walk of the workplace (and of food, where it can
 * be). If one is already going up within walking range, or the workplace is
 * still being built and hands will be free for it, the advice is to wait.
 */
export function adviceToStaff(state: GameState, data: GameData, workplace: Building): Advice {
  const risingCottage = cottageSiteWithinWalkOf(state, data, workplace);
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

/** A cottage within a short walk of the workplace, and of food where it can be. */
export function cottageToStaff(state: GameState, data: GameData, workplace: Building): BuildAction {
  const foodSource = nearestFoodSource(state, data, workplace);
  return {
    kind: 'build',
    buildingKind: 'cottage',
    islandId: workplace.islandId,
    purpose: { kind: 'withinWalkOf', buildingIds: foodSource === null ? [workplace.id] : [workplace.id, foodSource.id] },
  };
}

/** A cottage nobody can feed, or an island whose stores have run dry. Null when everyone can eat. */
export function adviceOnFood(state: GameState, data: GameData, islandId: string): Advice | null {
  const unreachable = buildingsOfKind(state, islandId, 'cottage').find((cottage) =>
    isHungryWithNoFoodInReach(state, data, cottage),
  );
  if (unreachable !== undefined) {
    return problem(
      'cottageOutOfReachOfFood',
      guidanceText.cottageOutOfReachOfFood(buildingName(state, data, unreachable.id)),
      { kind: 'demolish', buildingId: unreachable.id },
      unreachable.id,
    );
  }
  const someoneHungry = buildingsOfKind(state, islandId, 'cottage').some(
    (cottage) => (cottage.housing?.residentWorkerIds.length ?? 0) > 0 && cottage.housing?.residentsAreFed === false,
  );
  const isOutOfFood = storedOnIsland(state, data, islandId, 'food') < 1;
  if (!someoneHungry || !isOutOfFood || workingProducers(state, data, islandId, 'farm').length > 0) {
    return null;
  }
  if (islandId !== homeIslandId) {
    // Overseas there is no farmland to speak of: food comes by ship.
    return adviceToShipFoodTo(state, data, islandId);
  }
  const farm = buildingsOfKind(state, islandId, 'farm')[0];
  if (farm !== undefined) {
    return adviceForProducer(state, data, farm);
  }
  const storehouse = storehousesOf(state, data, islandId)[0];
  if (storehouse === undefined) {
    return null;
  }
  const action: BuildAction = {
    kind: 'build',
    buildingKind: 'farm',
    islandId,
    purpose: { kind: 'collectedBy', serverIds: [storehouse.id] },
  };
  return buildOrSaveUp(state, data, problem('storesOutOfFood', guidanceText.storesOutOfFood, action, null));
}

/**
 * A finished cottage with spare beds within a walk of the workplace: wait
 * for the settlers coming to it, or, if nothing is in reach for them to eat,
 * the fix for that. Null if no such cottage stands, or settlers are held
 * back for want of beds or work (a cottage or workplace is then the step).
 */
function adviceOnSettlersFor(state: GameState, data: GameData, workplace: Building): Advice | null {
  const reach = walkingReachFrom(state, workplace.islandId, workplace.tile, data.workers.walkingRangeTiles);
  const residentCount = data.buildings.cottage.housing?.residentCount ?? 0;
  const cottageWithSpareBeds = buildingsOfKind(state, workplace.islandId, 'cottage').find(
    (cottage) =>
      !isUnderConstruction(cottage) &&
      (cottage.housing?.residentWorkerIds.length ?? residentCount) < residentCount &&
      walkingDistanceTo(reach, cottage.tile) !== null,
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

/**
 * Settlers are held back because no spare bed has food in reach: the food
 * fix for the island if its stores are bare; a farm for an empty store by
 * the spare beds; otherwise, for beds with no store in reach at all,
 * rebuild the cottage nearer the stores (a full refund).
 */
export function adviceWhenSettlersCannotEat(state: GameState, data: GameData, islandId: string): Advice {
  const foodFix = adviceOnFood(state, data, islandId) ?? adviceOnBareStores(state, data, islandId);
  if (foodFix !== null) {
    return foodFix;
  }
  const residentCount = data.buildings.cottage.housing?.residentCount ?? 0;
  const hungryForSettlers = buildingsOfKind(state, islandId, 'cottage').filter(
    (cottage) =>
      !isUnderConstruction(cottage) &&
      (cottage.housing?.residentWorkerIds.length ?? residentCount) < residentCount &&
      !hasFoodInReach(state, data, cottage),
  );
  for (const cottage of hungryForSettlers) {
    const [emptyStore] = foodSourcesInReach(state, data, cottage, 'evenIfUnfinished').filter((source) => data.buildings[source.kind].isStorehouse);
    const farmFix = emptyStore === undefined ? null : adviceToStockFoodAt(state, data, emptyStore, populationText.emptyStoreByTheBeds(buildingName(state, data, emptyStore.id)));
    if (farmFix !== null) {
      return farmFix;
    }
  }
  const strandedCottage = hungryForSettlers.find((cottage) => foodSourcesInReach(state, data, cottage, 'evenIfUnfinished').length === 0);
  if (strandedCottage === undefined) {
    return waiting('settlersHeldBack', populationText.noFoodForNewcomers, null);
  }
  return problem(
    'settlersHeldBack',
    populationText.noFoodByTheBeds(buildingName(state, data, strandedCottage.id)),
    { kind: 'demolish', buildingId: strandedCottage.id },
    strandedCottage.id,
  );
}

/** The stores hold no food at all: a farm at home, food on the ship overseas. */
function adviceOnBareStores(state: GameState, data: GameData, islandId: string): Advice | null {
  if (storedOnIsland(state, data, islandId, 'food') >= 1) {
    return null;
  }
  if (islandId !== homeIslandId) {
    return adviceToShipFoodTo(state, data, islandId);
  }
  const farm = buildingsOfKind(state, islandId, 'farm').find((candidate) => adviceForProducer(state, data, candidate) !== null);
  if (farm !== undefined) {
    return adviceForProducer(state, data, farm);
  }
  const storehouse = storehousesOf(state, data, islandId)[0];
  if (storehouse === undefined || workingProducers(state, data, islandId, 'farm').length > 0) {
    return null;
  }
  const action: BuildAction = { kind: 'build', buildingKind: 'farm', islandId, purpose: { kind: 'collectedBy', serverIds: [storehouse.id] } };
  return buildOrSaveUp(state, data, problem('storesOutOfFood', guidanceText.storesOutOfFood, action, null));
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
function cottageSiteWithinWalkOf(state: GameState, data: GameData, workplace: Building): Building | null {
  const risingCottages = buildingsOfKind(state, workplace.islandId, 'cottage').filter((cottage) => isUnderConstruction(cottage));
  if (risingCottages.length === 0) {
    return null;
  }
  const reach = walkingReachFrom(state, workplace.islandId, workplace.tile, data.workers.walkingRangeTiles);
  return risingCottages.find((cottage) => walkingDistanceTo(reach, cottage.tile) !== null) ?? null;
}

function producedWords(data: GameData, producer: Building): string {
  const outputs = data.buildings[producer.kind].production?.outputs ?? {};
  const resource = data.resourceKinds.find((kind) => (outputs[kind] ?? 0) > 0) ?? 'wood';
  return resourceWords(data, resource);
}

function nearestOtherStorehouse(state: GameState, data: GameData, target: Building): Building | null {
  const distance = (building: Building) =>
    Math.hypot(building.tile.column - target.tile.column, building.tile.row - target.tile.row);
  const others = storehousesOf(state, data, target.islandId).filter((storehouse) => storehouse.id !== target.id);
  return [...others].sort((first, second) => distance(first) - distance(second))[0] ?? null;
}

/** Where workers would eat: the storehouse or served station nearest the workplace. */
function nearestFoodSource(state: GameState, data: GameData, workplace: Building): Building | null {
  const distance = (building: Building) =>
    Math.hypot(building.tile.column - workplace.tile.column, building.tile.row - workplace.tile.row);
  const sources = [
    ...storehousesOf(state, data, workplace.islandId),
    ...buildingsOfKind(state, workplace.islandId, 'station').filter((station) => isStationOnALine(state, station)),
  ];
  return [...sources].sort((first, second) => distance(first) - distance(second))[0] ?? null;
}

function preferStationsOnALine(state: GameState, stations: readonly Building[]): Building[] {
  return [
    ...stations.filter((station) => isStationOnALine(state, station)),
    ...stations.filter((station) => !isStationOnALine(state, station)),
  ];
}

function areOnTheSameLine(state: GameState, first: Building, second: Building): boolean {
  return trainLinesStoppingAt(state, first.id).some((line) => line.stopStationIds.includes(second.id));
}

function isEndOfALine(state: GameState, station: Building): boolean {
  return trainLinesStoppingAt(state, station.id).some(
    (line) => line.stopStationIds[0] === station.id || line.stopStationIds[line.stopStationIds.length - 1] === station.id,
  );
}
