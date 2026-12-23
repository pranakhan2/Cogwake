// Advice for settling an island that is worth having for one thing it digs:
// a harbour on its shore by the diggings, a sea route from home, a cottage
// and a mine or pit raised from what the ship brings, hands and food for
// the crew, and the good itself on the ship's load for the way back. The
// coal island (chapter 2) and the clay shoals (chapter 3) are both settled
// this way; each brings its own words.

import type { BuildingKind, GameData, ResourceKind } from '../../game-data';
import { findConstructionPayer, isUnderConstruction, type Building, type GameState, type IslandId } from '../../simulation';
import { buildingName } from '../queries/names';
import { populationFiguresOf } from '../queries/population';
import { chapterTwoText, resourceListWords } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice, AdviceId } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, hasWorkedOutItsLand, homeIslandId, storehousesOf } from './islandFacts';
import { adviceOnPopulationBalance } from './populationAdvice';
import { adviceForProducer } from './producerAdvice';
import { adviceToReachTheHarbour } from './seaGoalAdvice';
import { adviceToLoad, adviceToShipOnlyFood, adviceToShipWhatIsShort, hasMaterialsOverseas, voyageTo, type Voyage } from './seaVoyage';
import { suggestedSites } from './siteSuggestions';
import { canSupply } from './supplyReach';

export interface MiningIslandWords {
  readonly harbourAtHomeAgain: string;
  readonly buildHarbour: string;
  readonly lightingTheLamp: string;
  readonly chartSeaRoute: string;
  readonly shipFood: string;
  readonly shipOnlyFood: string;
  readonly buildCottage: string;
  readonly buildMine: string;
  readonly loadGoods: (goods: string) => string;
  readonly waitForGoods: (stored: number, required: number) => string;
}

export interface MiningIsland {
  readonly islandId: IslandId;
  readonly mineKind: BuildingKind;
  /** What the mine digs and the ship brings home. */
  readonly good: ResourceKind;
  readonly buildMineAdviceId: AdviceId;
  readonly waitForGoodsAdviceId: AdviceId;
  readonly words: MiningIslandWords;
}

/** For the goal that asks for a harbour there. */
export function adviseOnReachingIsland(state: GameState, data: GameData, island: MiningIsland): Advice {
  return adviceToRaiseHarbours(state, data, island) ?? waiting('waitForConstruction', island.words.lightingTheLamp);
}

/** For the goal that asks for so much of the island's good in the home stores. */
export function adviseOnBringingGoodsHome(state: GameState, data: GameData, island: MiningIsland, progress: GoalProgress): Advice {
  const { islandId, words } = island;
  const harbours = adviceToRaiseHarbours(state, data, island);
  if (harbours !== null) {
    return harbours;
  }
  const [homeHarbour] = buildingsOfKind(state, homeIslandId, 'harbour');
  const [farHarbour] = buildingsOfKind(state, islandId, 'harbour');
  const voyage = voyageTo(state, islandId);
  const wait = waiting(island.waitForGoodsAdviceId, words.waitForGoods(progress.achieved, progress.required));
  if (homeHarbour === undefined || farHarbour === undefined) {
    return wait;
  }
  if (voyage === null) {
    return step('chartSeaRoute', words.chartSeaRoute, { kind: 'chartSeaRoute', fromHarbourId: homeHarbour.id, toHarbourId: farHarbour.id }, homeHarbour.id);
  }
  const settling = adviceToSettle(state, data, island, farHarbour);
  // Before the island is told to do with grain alone, it must have nothing left to build that wood or stone is on its way for.
  const isStillBuilding = hasMaterialsOverseas(state, data, islandId) && isWaitingForMaterials(state, data, island, settling);
  const supplies = isStillBuilding ? settling : adviceOnSupplies(state, data, island, voyage);
  const advice =
    supplies ??
    adviceToReachTheHarbour(state, data, homeHarbour) ??
    settling ??
    adviceToLoad(data, voyage, voyage.homeward, [island.good], 'loadShipReturn', words.loadGoods) ??
    adviceOnFood(state, data, islandId) ??
    adviceOnFood(state, data, homeIslandId) ??
    adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, islandId)) ??
    wait;
  return advice.id === 'shipBringsSupplies' ? (adviceIfHomeHarbourIsCutOff(state, data, voyage, homeHarbour) ?? advice) : advice;
}

/**
 * The ship is to bring goods the home harbour has none of, and what home has
 * lies where neither cart nor train can fetch it from: say so, and what would
 * carry it, rather than wait for a ship that will come empty for ever.
 */
function adviceIfHomeHarbourIsCutOff(state: GameState, data: GameData, voyage: Voyage, homeHarbour: Building): Advice | null {
  const stores = storehousesOf(state, data, homeIslandId);
  const holdersOf = (resource: ResourceKind) => stores.filter((store) => (store.storage[resource] ?? 0) >= 1);
  const cannotReachTheHarbour = (store: Building) => store.id !== homeHarbour.id && !canSupply(state, data, store, homeHarbour);
  const cutOff = voyage.route.manifests[voyage.outward].filter((resource) => holdersOf(resource).length > 0 && holdersOf(resource).every(cannotReachTheHarbour));
  const store = cutOff.flatMap(holdersOf)[0];
  return store === undefined
    ? null
    : problem('homeHarbourCutOff', chapterTwoText.homeHarbourCutOff(resourceListWords(data, cutOff), buildingName(state, data, store.id)), null, homeHarbour.id);
}

/** A finished harbour on each shore: build whichever is missing, wait for whichever is rising; null once both stand. */
function adviceToRaiseHarbours(state: GameState, data: GameData, { islandId, words }: MiningIsland): Advice | null {
  const farCentre = state.islands[islandId]?.centreTile ?? { column: 0, row: 0 };
  const [homeHarbour] = buildingsOfKind(state, homeIslandId, 'harbour');
  if (homeHarbour === undefined) {
    const action: BuildAction = { kind: 'build', buildingKind: 'harbour', islandId: homeIslandId, purpose: { kind: 'nearTile', tile: farCentre } };
    return buildOrSaveUp(state, data, step('buildHarbourAtHome', words.harbourAtHomeAgain, action));
  }
  const [farHarbour] = buildingsOfKind(state, islandId, 'harbour');
  if (farHarbour === undefined) {
    const byTheDiggings: BuildAction = { kind: 'build', buildingKind: 'harbour', islandId, purpose: { kind: 'besideOre' } };
    const action: BuildAction =
      suggestedSites(state, data, byTheDiggings).length > 0 ? byTheDiggings : { ...byTheDiggings, purpose: { kind: 'nearTile', tile: homeHarbour.tile } };
    return buildOrSaveUp(state, data, step('buildHarbourOverseas', words.buildHarbour, action));
  }
  const rising = [homeHarbour, farHarbour].find((harbour) => isUnderConstruction(harbour));
  return rising === undefined ? null : adviceWhileUnderConstruction(state, data, rising);
}

/** Wood and stone (and grain) while the island still has to build with them, then only grain. */
function adviceOnSupplies(state: GameState, data: GameData, { islandId, words }: MiningIsland, voyage: Voyage): Advice | null {
  if (!hasMaterialsOverseas(state, data, islandId)) {
    return adviceToShipWhatIsShort(state, data, voyage, islandId);
  }
  return adviceToShipOnlyFood(voyage, words.shipOnlyFood) ?? adviceToLoad(data, voyage, voyage.outward, ['food'], 'loadShipOutbound', () => words.shipFood);
}

/**
 * Whether the settling advice, its first buildings raised, is to ship wood or
 * stone or to wait for the ship bringing them: a second cottage, say, where
 * the first is too far from the diggings. Taking them off the ship then would only have them asked for again.
 */
function isWaitingForMaterials(state: GameState, data: GameData, { islandId, mineKind }: MiningIsland, settling: Advice | null): boolean {
  if (settling?.action?.kind === 'loadShip') {
    return settling.action.resources.some((resource) => resource === 'wood' || resource === 'stone');
  }
  const cannotPayFor = (kind: BuildingKind) => !findConstructionPayer(state, data, kind, islandId).canPay;
  return settling?.id === 'shipBringsSupplies' && (cannotPayFor('cottage') || cannotPayFor(mineKind));
}

/** Beds first, so the crew can settle while the mine rises; then the mine, and whatever stops it delivering. */
function adviceToSettle(state: GameState, data: GameData, { islandId, mineKind, buildMineAdviceId, words }: MiningIsland, harbour: Building): Advice | null {
  if (buildingsOfKind(state, islandId, 'cottage').length === 0) {
    const action: BuildAction = { kind: 'build', buildingKind: 'cottage', islandId, purpose: { kind: 'withinWalkOf', placeIds: [harbour.id] } };
    return buildOrSaveUp(state, data, step('buildCottageOverseas', words.buildCottage, action));
  }
  const mine = buildingsOfKind(state, islandId, mineKind).find((candidate) => !hasWorkedOutItsLand(state, candidate));
  if (mine !== undefined) {
    return adviceForProducer(state, data, mine);
  }
  const action: BuildAction = { kind: 'build', buildingKind: mineKind, islandId, purpose: { kind: 'collectedBy', hubIds: [harbour.id] } };
  return buildOrSaveUp(state, data, step(buildMineAdviceId, words.buildMine, action));
}
