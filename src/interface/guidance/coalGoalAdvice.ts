// Advice for chapter 2's goals on the coal island: Black isle (a harbour on
// its shore, by the seams) and Coal comes home (a sea route from home, a
// cottage and a coal mine raised from what the ship brings, hands and food
// for the miners, and coal on the ship's load for the way back).

import type { GameData } from '../../game-data';
import { isUnderConstruction, type Building, type GameState } from '../../simulation';
import { populationFiguresOf } from '../queries/population';
import { chapterTwoText } from '../text';
import { buildOrSaveUp, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, coalIslandId, hasWorkedOutItsLand, homeIslandId } from './islandFacts';
import { adviceOnPopulationBalance } from './populationAdvice';
import { adviceForProducer } from './producerAdvice';
import { adviceToReachTheHarbour } from './seaGoalAdvice';
import { adviceToLoad, adviceToShipOnlyFood, adviceToShipWhatIsShort, hasMaterialsOverseas, voyageTo, type Voyage } from './seaVoyage';
import { suggestedSites } from './siteSuggestions';

export function adviseOnBlackIsle(state: GameState, data: GameData): Advice {
  return adviceToRaiseHarbours(state, data) ?? waiting('waitForConstruction', chapterTwoText.lightingTheLamp);
}

export function adviseOnCoalHome(state: GameState, data: GameData, progress: GoalProgress): Advice {
  const harbours = adviceToRaiseHarbours(state, data);
  if (harbours !== null) {
    return harbours;
  }
  const [homeHarbour] = buildingsOfKind(state, homeIslandId, 'harbour');
  const [coalHarbour] = buildingsOfKind(state, coalIslandId, 'harbour');
  const voyage = voyageTo(state, coalIslandId);
  const wait = waiting('waitForCoal', chapterTwoText.waitForCoal(progress.achieved, progress.required));
  if (homeHarbour === undefined || coalHarbour === undefined) {
    return wait;
  }
  if (voyage === null) {
    return step('chartSeaRoute', chapterTwoText.chartSeaRoute, { kind: 'chartSeaRoute', fromHarbourId: homeHarbour.id, toHarbourId: coalHarbour.id }, homeHarbour.id);
  }
  return (
    adviceOnSupplies(state, data, voyage) ??
    adviceToReachTheHarbour(state, data, homeHarbour) ??
    adviceToSettle(state, data, coalHarbour) ??
    adviceToLoad(data, voyage, voyage.homeward, ['coal'], 'loadShipReturn', chapterTwoText.loadCoal) ??
    adviceOnFood(state, data, coalIslandId) ??
    adviceOnFood(state, data, homeIslandId) ??
    adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, coalIslandId)) ??
    wait
  );
}

/** A finished harbour on each shore: build whichever is missing, wait for whichever is rising; null once both stand. */
function adviceToRaiseHarbours(state: GameState, data: GameData): Advice | null {
  const coalCentre = state.islands[coalIslandId]?.centreTile ?? { column: 0, row: 0 };
  const [homeHarbour] = buildingsOfKind(state, homeIslandId, 'harbour');
  if (homeHarbour === undefined) {
    const action: BuildAction = { kind: 'build', buildingKind: 'harbour', islandId: homeIslandId, purpose: { kind: 'nearTile', tile: coalCentre } };
    return buildOrSaveUp(state, data, step('buildHarbourAtHome', chapterTwoText.harbourAtHomeAgain, action));
  }
  const [coalHarbour] = buildingsOfKind(state, coalIslandId, 'harbour');
  if (coalHarbour === undefined) {
    const besideTheSeams: BuildAction = { kind: 'build', buildingKind: 'harbour', islandId: coalIslandId, purpose: { kind: 'besideOre' } };
    const action: BuildAction =
      suggestedSites(state, data, besideTheSeams).length > 0 ? besideTheSeams : { ...besideTheSeams, purpose: { kind: 'nearTile', tile: homeHarbour.tile } };
    return buildOrSaveUp(state, data, step('buildHarbourOverseas', chapterTwoText.buildHarbourOnTheBlackIsle, action));
  }
  const rising = [homeHarbour, coalHarbour].find((harbour) => isUnderConstruction(harbour));
  return rising === undefined ? null : adviceWhileUnderConstruction(state, data, rising);
}

/** Wood and stone (and grain) while the island still has to build with them, then only grain. */
function adviceOnSupplies(state: GameState, data: GameData, voyage: Voyage): Advice | null {
  if (!hasMaterialsOverseas(state, data, coalIslandId)) {
    return adviceToShipWhatIsShort(state, data, voyage, coalIslandId);
  }
  return (
    adviceToShipOnlyFood(voyage, chapterTwoText.shipOnlyFood) ??
    adviceToLoad(data, voyage, voyage.outward, ['food'], 'loadShipOutbound', () => chapterTwoText.shipFood)
  );
}

/** Beds first, so miners can settle while the mine rises; then the mine, and whatever stops it delivering. */
function adviceToSettle(state: GameState, data: GameData, harbour: Building): Advice | null {
  if (buildingsOfKind(state, coalIslandId, 'cottage').length === 0) {
    const action: BuildAction = { kind: 'build', buildingKind: 'cottage', islandId: coalIslandId, purpose: { kind: 'withinWalkOf', placeIds: [harbour.id] } };
    return buildOrSaveUp(state, data, step('buildCottageOverseas', chapterTwoText.buildCottage, action));
  }
  const mine = buildingsOfKind(state, coalIslandId, 'coalMine').find((candidate) => !hasWorkedOutItsLand(state, candidate));
  if (mine !== undefined) {
    return adviceForProducer(state, data, mine);
  }
  const action: BuildAction = { kind: 'build', buildingKind: 'coalMine', islandId: coalIslandId, purpose: { kind: 'collectedBy', hubIds: [harbour.id] } };
  return buildOrSaveUp(state, data, step('buildCoalMine', chapterTwoText.buildCoalMine, action));
}
