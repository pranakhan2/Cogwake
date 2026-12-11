// Advice about the buildings that make things happen: a producer whose goods
// nobody collects (link it by rail), a workplace nobody works at (a cottage
// nearby), a cottage too far from any food, an island out of food. Each
// names the building, so a tap brings the camera to it.

import type { GameData } from '../../game-data';
import { trainLinesStoppingAt, type Building, type GameState } from '../../simulation';
import { stationsServing } from '../queries/catchment';
import { buildingName } from '../queries/names';
import { whyPostsAreEmpty } from '../queries/staffing';
import { guidanceText, resourceWords } from '../text';
import { buildOrSaveUp, problem, step, type AdviceWith, type BuildAction } from './adviceBuilders';
import { adviceToShipIn } from './shippingAdvice';
import type { Advice } from './adviceTypes';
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

/** What stops the producer from delivering, and its fix; null if it is collected and staffed. */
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
  const reaches = (station: Building, building: Building) => stationsServing(state, data, building).some((other) => other.id === station.id);
  const targetStation = preferStationsOnALine(
    state,
    stationsServing(state, data, target).filter((station) => !reaches(station, storehouse)),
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
  const storehouseStation = preferStationsOnALine(state, stationsServing(state, data, storehouse)).find(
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

/** A cottage within a short walk of the workplace (and of food, where it can be). */
export function adviceToStaff(state: GameState, data: GameData, workplace: Building): Advice {
  const name = buildingName(state, data, workplace.id);
  const reason = whyPostsAreEmpty(state, data, workplace);
  const text =
    reason === 'everyoneEmployed'
      ? guidanceText.everyoneBusy(name)
      : reason === 'nobodyCanReach'
        ? guidanceText.nobodyCanReach(name)
        : guidanceText.needsWorkers(name);
  const foodSource = nearestFoodSource(state, data, workplace);
  const action: BuildAction = {
    kind: 'build',
    buildingKind: 'cottage',
    islandId: workplace.islandId,
    purpose: { kind: 'withinWalkOf', buildingIds: foodSource === null ? [workplace.id] : [workplace.id, foodSource.id] },
  };
  return buildOrSaveUp(state, data, problem('nobodyWorksThere', text, action, workplace.id));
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
  const someoneHungry = buildingsOfKind(state, islandId, 'cottage').some((cottage) => cottage.housing?.residentsAreFed === false);
  const isOutOfFood = storedOnIsland(state, data, islandId, 'food') < 1;
  if (!someoneHungry || !isOutOfFood || workingProducers(state, data, islandId, 'farm').length > 0) {
    return null;
  }
  if (islandId !== homeIslandId) {
    // Overseas there is no farmland to speak of: food comes by ship.
    return adviceToShipIn(state, data, islandId, 'food', {
      toLoad: guidanceText.shipFoodOverseas,
      onItsWay: guidanceText.foodOnTheShip,
    });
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
