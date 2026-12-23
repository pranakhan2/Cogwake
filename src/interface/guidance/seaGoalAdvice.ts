// Advice for the first two goals that reach across the sea: Set sail (a
// harbour on the iron island, a route there and supplies on the ship) and
// Foothold (a cottage, then an iron mine and its workers on the iron
// island, with the ship carrying only food once the island has the wood and
// stone it needs). The last,
// First pour, is in firstPourAdvice; the voyage itself in seaVoyage.

import type { GameData, ResourceKind } from '../../game-data';
import { isUnderConstruction, type Building, type GameState } from '../../simulation';
import { hubsServing } from '../queries/cartService';
import { populationFiguresOf } from '../queries/population';
import { guidanceText } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import { adviceOnPopulationBalance } from './populationAdvice';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, hasWorkersAssigned, homeIslandId, homesOn, ironIslandId } from './islandFacts';
import { adviceOnceSupplied } from './overseasMaterials';
import { adviceToStaff, roadsThatBringIn } from './producerAdvice';
import { adviceToLayRoad } from './railwaySteps';
import { adviceToLoad, adviceToShipWhatIsShort, ironIslandHasMaterials, voyageToIronIsland } from './seaVoyage';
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
export function adviceToReachTheHarbour(state: GameState, data: GameData, harbour: Building): Advice | null {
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
  const ironHarbour = voyage === null ? undefined : state.buildings[voyage.farHarbourId];
  if (voyage === null || ironHarbour === undefined) {
    return adviseOnSetSail(state, data, progress);
  }
  const settling = adviceToSettleTheIronIsland(state, data, ironHarbour);
  const supplies = ironIslandHasMaterials(state, data)
    ? adviceOnceSupplied(state, data, voyage, ironIslandId, settling, guidanceText.shipOnlyFoodOverseas)
    : adviceToShipWhatIsShort(state, data, voyage);
  return (
    supplies ??
    settling ??
    adviceOnFood(state, data, ironIslandId) ??
    adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, ironIslandId)) ??
    waiting('waitForOre', guidanceText.waitForOre, buildingsOfKind(state, ironIslandId, 'ironMine')[0]?.id ?? null)
  );
}

/** Beds before the mine, so miners can settle while it rises; then the mine, and hands for it. */
function adviceToSettleTheIronIsland(state: GameState, data: GameData, ironHarbour: Building): Advice | null {
  if (homesOn(state, ironIslandId).length === 0) {
    const action: BuildAction = { kind: 'build', buildingKind: 'cottage', islandId: ironIslandId, purpose: { kind: 'withinWalkOf', placeIds: [ironHarbour.id] } };
    return buildOrSaveUp(state, data, step('buildCottageOverseas', guidanceText.buildCottageOverseas, action));
  }
  const mine = buildingsOfKind(state, ironIslandId, 'ironMine')[0];
  if (mine === undefined) {
    return adviceToBuildMine(state, data, ironHarbour);
  }
  return hasWorkersAssigned(mine) ? null : adviceToStaff(state, data, mine);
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
