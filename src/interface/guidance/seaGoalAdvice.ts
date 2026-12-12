// Advice for the three goals that reach across the sea: Set sail (a harbour
// on the iron island, a route there and supplies on the ship), Foothold (an
// iron mine and its workers on the iron island) and First pour (ore home,
// and a smelter by the home harbour). The guidance follows the plainest way to play them;
// a player who smelts on the iron island instead is told what to wait for.

import type { GameData, ResourceKind } from '../../game-data';
import {
  isUnderConstruction,
  seaRoutesUsingHarbour,
  type Building,
  type GameState,
  type SeaRoute,
  type SeaRouteDirection,
} from '../../simulation';
import { hubsServing } from '../queries/cartService';
import { buildingName } from '../queries/names';
import { populationFiguresOf } from '../queries/population';
import { guidanceText, resourceListWords } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import { adviceOnPopulationBalance } from './populationAdvice';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, hasWorkersAssigned, homeIslandId, ironIslandId, servedStationFor } from './islandFacts';
import { adviceForProducer, adviceToStaff, roadsThatBringIn } from './producerAdvice';
import { adviceToLayRoad } from './railwaySteps';
import { suggestedSites } from './siteSuggestions';

/** What the iron island needs from home to get started: food for its workers, wood and stone to build. */
const suppliesForTheIronIsland: readonly ResourceKind[] = ['food', 'wood', 'stone'];

export function adviseOnSetSail(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const homeHarbour = buildingsOfKind(state, homeIslandId, 'harbour')[0];
  const ironIsland = state.islands[ironIslandId];
  if (homeHarbour === undefined) {
    const action: BuildAction = {
      kind: 'build',
      buildingKind: 'harbour',
      islandId: homeIslandId,
      purpose: { kind: 'nearTile', tile: ironIsland?.centreTile ?? { column: 0, row: 0 } },
    };
    return buildOrSaveUp(state, data, step('buildHarbourAtHome', guidanceText.buildHarbourAtHome, action));
  }
  const ironHarbour = buildingsOfKind(state, ironIslandId, 'harbour')[0];
  if (ironHarbour === undefined) {
    const besideOre: BuildAction = { kind: 'build', buildingKind: 'harbour', islandId: ironIslandId, purpose: { kind: 'besideOre' } };
    const action: BuildAction =
      suggestedSites(state, data, besideOre).length > 0 ? besideOre : { ...besideOre, purpose: { kind: 'nearTile', tile: homeHarbour.tile } };
    return buildOrSaveUp(state, data, step('buildHarbourOverseas', guidanceText.buildHarbourOverseas, action));
  }
  // A ship can only be sent once both harbours stand.
  const risingHarbour = [homeHarbour, ironHarbour].find((harbour) => isUnderConstruction(harbour));
  if (risingHarbour !== undefined) {
    return adviceWhileUnderConstruction(state, data, risingHarbour);
  }
  const voyage = voyageToIronIsland(state);
  if (voyage === null) {
    return step(
      'chartSeaRoute',
      guidanceText.chartSeaRoute,
      { kind: 'chartSeaRoute', fromHarbourId: homeHarbour.id, toHarbourId: ironHarbour.id },
      homeHarbour.id,
    );
  }
  return (
    adviceToLoad(data, voyage, voyage.outward, suppliesForTheIronIsland, 'loadShipOutbound', guidanceText.loadShipOutbound) ??
    adviceToReachTheHarbour(state, data, homeHarbour) ??
    waiting('shipBringsSupplies', guidanceText.waitForLanding(progress.achieved, progress.required), homeHarbour.id)
  );
}

/** A road to a home harbour that no cart reaches, so goods can get to the ship; null while carts reach it. */
function adviceToReachTheHarbour(state: GameState, data: GameData, harbour: Building): Advice | null {
  if (hubsServing(state, data, harbour.id).length > 0) {
    return null;
  }
  const [road] = roadsThatBringIn(state, data, harbour.id);
  if (road === undefined) {
    return null;
  }
  const advice = problem('harbourOutOfReach', guidanceText.harbourOutOfReach, { kind: 'layRoad', drawnTiles: road.routeTiles }, harbour.id);
  return adviceToLayRoad(state, data, advice, road.routeTiles);
}

export function adviseOnFoothold(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const voyage = voyageToIronIsland(state);
  const ironHarbour = voyage === null ? undefined : state.buildings[voyage.ironHarbourId];
  if (voyage === null || ironHarbour === undefined) {
    return adviseOnSetSail(state, data, progress);
  }
  const mine = buildingsOfKind(state, ironIslandId, 'ironMine')[0];
  if (mine === undefined) {
    return adviceToBuildMine(state, data, ironHarbour);
  }
  if (!hasWorkersAssigned(mine)) {
    return adviceToStaff(state, data, mine);
  }
  return (
    adviceOnFood(state, data, ironIslandId) ??
    adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, ironIslandId)) ??
    waiting('waitForOre', guidanceText.waitForOre, mine.id)
  );
}

export function adviseOnFirstPour(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const voyage = voyageToIronIsland(state);
  const smelters = Object.values(state.buildings).filter((building) => building.kind === 'smelter');
  const isSmeltingOverseas = smelters.some((smelter) => smelter.islandId === ironIslandId);
  if (voyage !== null && !isSmeltingOverseas) {
    const oreHome = adviceToLoad(data, voyage, voyage.homeward, ['ironOre'], 'loadShipReturn', guidanceText.loadShipReturn);
    if (oreHome !== null) {
      return oreHome;
    }
    const keepMaterialsHome = adviceToShipOnlyFood(voyage);
    if (keepMaterialsHome !== null) {
      return keepMaterialsHome;
    }
  }
  const homeHarbour = voyage === null ? undefined : state.buildings[voyage.homeHarbourId];
  if (smelters.length === 0 && homeHarbour !== undefined) {
    // Beside the harbour for the ore, and its station too, so trains bring it wood.
    const harbourStation = servedStationFor(state, data, homeHarbour);
    const action: BuildAction = {
      kind: 'build',
      buildingKind: 'smelter',
      islandId: homeIslandId,
      purpose: { kind: 'collectedBy', hubIds: harbourStation === null ? [homeHarbour.id] : [homeHarbour.id, harbourStation.id] },
    };
    return buildOrSaveUp(state, data, step('buildSmelter', guidanceText.buildSmelter, action));
  }
  const fix = adviceForIronMaking(state, data, smelters);
  return (
    fix ??
    adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, homeIslandId)) ??
    waiting('waitForIron', guidanceText.waitForIron(progress.achieved, progress.required))
  );
}

/** The mine and the smelter each need hands, and the smelter its ore and wood. */
function adviceForIronMaking(state: GameState, data: GameData, smelters: readonly Building[]): Advice | null {
  const mine = buildingsOfKind(state, ironIslandId, 'ironMine')[0];
  for (const producer of [...(mine === undefined ? [] : [mine]), ...smelters]) {
    const fix = adviceForProducer(state, data, producer);
    if (fix !== null) {
      return fix;
    }
  }
  const starvedSmelter = smelters.find((smelter) => smelter.production?.stall === 'missingInputs');
  if (starvedSmelter !== undefined && starvedSmelter.production?.completedCycles === 0) {
    return waiting('smelterWaitingForInputs', guidanceText.smelterWaitingForInputs(buildingName(state, data, starvedSmelter.id)), starvedSmelter.id);
  }
  return adviceOnFood(state, data, homeIslandId) ?? adviceOnFood(state, data, ironIslandId);
}

/** An iron mine inside the iron harbour's reach if the ore allows, otherwise as near the harbour as it can go. */
function adviceToBuildMine(state: GameState, data: GameData, ironHarbour: Building): Advice {
  const inReach: BuildAction = {
    kind: 'build',
    buildingKind: 'ironMine',
    islandId: ironIslandId,
    purpose: { kind: 'collectedBy', hubIds: [ironHarbour.id] },
  };
  const action: BuildAction =
    suggestedSites(state, data, inReach).length > 0 ? inReach : { ...inReach, purpose: { kind: 'nearTile', tile: ironHarbour.tile } };
  return buildOrSaveUp(state, data, step('buildIronMine', guidanceText.buildIronMine, action));
}

/**
 * Once the mine stands, the iron island needs only food. Trains keep the
 * home harbour stocked with a hold load of everything the ship takes out, so
 * shipping wood and stone too would drain the depot the smelter is paid from.
 */
function adviceToShipOnlyFood(voyage: Voyage): Advice | null {
  const outwardLoad = voyage.route.manifests[voyage.outward];
  if (!outwardLoad.includes('wood') && !outwardLoad.includes('stone')) {
    return null;
  }
  return step('shipOnlyFood', guidanceText.shipOnlyFood, {
    kind: 'loadShip',
    seaRouteId: voyage.route.id,
    direction: voyage.outward,
    resources: outwardLoad.filter((resource) => resource !== 'wood' && resource !== 'stone'),
  });
}

/** The sea route between the islands, and which direction sails each way. */
interface Voyage {
  readonly route: SeaRoute;
  readonly homeHarbourId: string;
  readonly ironHarbourId: string;
  readonly outward: SeaRouteDirection;
  readonly homeward: SeaRouteDirection;
}

function voyageToIronIsland(state: GameState): Voyage | null {
  for (const harbour of buildingsOfKind(state, homeIslandId, 'harbour')) {
    for (const route of seaRoutesUsingHarbour(state, harbour.id)) {
      const startsAtHome = route.originHarbourId === harbour.id;
      const otherEndId = startsAtHome ? route.destinationHarbourId : route.originHarbourId;
      if (state.buildings[otherEndId]?.islandId === ironIslandId) {
        return {
          route,
          homeHarbourId: harbour.id,
          ironHarbourId: otherEndId,
          outward: startsAtHome ? 'outbound' : 'return',
          homeward: startsAtHome ? 'return' : 'outbound',
        };
      }
    }
  }
  return null;
}

/** A tap that adds the missing goods to what the ship loads in that direction; null if it loads them all. */
function adviceToLoad(
  data: GameData,
  voyage: Voyage,
  direction: SeaRouteDirection,
  wanted: readonly ResourceKind[],
  id: 'loadShipOutbound' | 'loadShipReturn',
  describe: (goods: string) => string,
): Advice | null {
  const manifest = voyage.route.manifests[direction];
  const missing = wanted.filter((resource) => !manifest.includes(resource));
  if (missing.length === 0) {
    return null;
  }
  return step(id, describe(resourceListWords(data, missing)), {
    kind: 'loadShip',
    seaRouteId: voyage.route.id,
    direction,
    resources: [...manifest, ...missing],
  });
}

