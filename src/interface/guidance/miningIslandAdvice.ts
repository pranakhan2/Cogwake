// Advice for settling an island that is worth having for one thing it digs:
// a harbour on its shore by the diggings, a sea route from home, a cottage
// and a mine or pit raised from what the ship brings, hands and food for
// the crew, and the good itself on the ship's load for the way back. The
// coal island (chapter 2), the clay shoals (chapter 3) and the copper island
// (chapter 4) are all settled this way; each brings its own words. The sky
// island (chapter 5) is too, from airship dock to airship dock.

import type { BuildingKind, GameData, ResourceKind } from '../../game-data';
import { isUnderConstruction, type Building, type GameState, type IslandId } from '../../simulation';
import { buildingName } from '../queries/names';
import { hubsServing } from '../queries/cartService';
import { populationFiguresOf } from '../queries/population';
import { chapterTwoText, resourceListWords } from '../text';
import { buildOrSaveUp, problem, step, waiting, type BuildAction } from './adviceBuilders';
import type { Advice, AdviceId, SitePurpose } from './adviceTypes';
import { adviceWhileUnderConstruction } from './constructionAdvice';
import type { GoalProgress } from './homeGoalAdvice';
import { adviceOnFood } from './hungerAdvice';
import { buildingsOfKind, hasWorkedOutItsLand, homeIslandId, homesOn, mainStorehouseOf, storehousesOf } from './islandFacts';
import { adviceOnPopulationBalance } from './populationAdvice';
import { adviceForProducer } from './producerAdvice';
import { withARoadBetween } from './roadBetween';
import { adviceToReachTheHarbour } from './seaGoalAdvice';
import { adviceOnceSupplied } from './overseasMaterials';
import { adviceToLoad, adviceToShipWhatIsShort, hasMaterialsOverseas, voyageTo, type Voyage } from './seaVoyage';
import { suggestedSites } from './siteSuggestions';
import { canSupply } from './supplyReach';
import { isInCartReach } from './travelReach';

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
  /** How it is reached: by ship from harbour to harbour, or by airship from dock to dock. */
  readonly dockKind: 'harbour' | 'airshipDock';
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
  const { islandId, dockKind, words } = island;
  const harbours = adviceToRaiseHarbours(state, data, island);
  if (harbours !== null) {
    return harbours;
  }
  const [homeHarbour] = buildingsOfKind(state, homeIslandId, dockKind);
  const [farHarbour] = buildingsOfKind(state, islandId, dockKind);
  const voyage = voyageTo(state, islandId, dockKind);
  const wait = waiting(island.waitForGoodsAdviceId, words.waitForGoods(progress.achieved, progress.required));
  if (homeHarbour === undefined || farHarbour === undefined) {
    return wait;
  }
  if (voyage === null) {
    return step('chartSeaRoute', words.chartSeaRoute, { kind: 'chartSeaRoute', fromHarbourId: homeHarbour.id, toHarbourId: farHarbour.id, ...(dockKind === 'airshipDock' ? { vessel: 'airship' } : {}) }, homeHarbour.id);
  }
  // Worked out before the supplies, for whatever it asks the ship to bring must not be taken off the load again.
  const onceSupplied =
    adviceToSettle(state, data, island, farHarbour) ??
    adviceToLoad(data, voyage, voyage.homeward, [island.good], 'loadShipReturn', words.loadGoods) ??
    adviceOnFood(state, data, islandId) ??
    adviceOnFood(state, data, homeIslandId) ??
    adviceOnPopulationBalance(state, data, populationFiguresOf(state, data, islandId));
  const advice = adviceOnSupplies(state, data, island, voyage, onceSupplied) ?? adviceToReachTheHarbour(state, data, homeHarbour) ?? onceSupplied ?? wait;
  return advice.id === 'shipBringsSupplies' ? (adviceIfHomeHarbourIsCutOff(state, data, voyage, homeHarbour) ?? adviceToFillTheHold(state, data, voyage, homeHarbour) ?? advice) : advice;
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
  if (store === undefined) {
    return null;
  }
  const words = chapterTwoText.homeHarbourCutOff(resourceListWords(data, cutOff), buildingName(state, data, store.id));
  return withARoadBetween(state, data, problem('homeHarbourCutOff', words, null, homeHarbour.id), store, homeHarbour);
}

/**
 * No hub's carts reach the home harbour, so what the ship is to bring must
 * be made beside it (a long haul from the depot comes only when its carts
 * have nothing nearer to do): whatever keeps the harbour's own camp or
 * quarry from making the goods it has run out of. With no camp of its own,
 * what would carry the goods from the stores sooner.
 */
function adviceToFillTheHold(state: GameState, data: GameData, voyage: Voyage, homeHarbour: Building): Advice | null {
  if (hubsServing(state, data, homeHarbour.id).length > 0) {
    return null;
  }
  const lacking = voyage.route.manifests[voyage.outward].filter((resource) => (homeHarbour.storage[resource] ?? 0) < 1);
  const makersBesideTheHarbour = Object.values(state.buildings).filter(
    (building) =>
      building.islandId === homeIslandId &&
      lacking.some((resource) => (data.buildings[building.kind].production?.outputs[resource] ?? 0) > 0) &&
      isInCartReach(state, data, homeHarbour.tile, building.tile),
  );
  if (makersBesideTheHarbour.length > 0) {
    return makersBesideTheHarbour.map((maker) => adviceForProducer(state, data, maker)).find((advice) => advice !== null) ?? null;
  }
  const farStore = storehousesOf(state, data, homeIslandId).find((store) => lacking.some((resource) => (store.storage[resource] ?? 0) >= 1));
  if (farStore === undefined) {
    return null;
  }
  const words = chapterTwoText.homeHarbourFarFromStores(resourceListWords(data, lacking), buildingName(state, data, farStore.id));
  return withARoadBetween(state, data, problem('homeHarbourFarFromStores', words, null, homeHarbour.id), farStore, homeHarbour);
}

/** A finished harbour (or airship dock) at each end: build whichever is missing, wait for whichever is rising; null once both stand. */
function adviceToRaiseHarbours(state: GameState, data: GameData, { islandId, dockKind, words }: MiningIsland): Advice | null {
  const [homeHarbour] = buildingsOfKind(state, homeIslandId, dockKind);
  if (homeHarbour === undefined) {
    const action: BuildAction = { kind: 'build', buildingKind: dockKind, islandId: homeIslandId, purpose: purposeOfHomeDock(state, data, islandId, dockKind) };
    return buildOrSaveUp(state, data, step('buildHarbourAtHome', words.harbourAtHomeAgain, action));
  }
  const [farHarbour] = buildingsOfKind(state, islandId, dockKind);
  if (farHarbour === undefined) {
    const byTheDiggings: BuildAction = { kind: 'build', buildingKind: dockKind, islandId, purpose: { kind: 'besideOre' } };
    const action: BuildAction =
      suggestedSites(state, data, byTheDiggings).length > 0 ? byTheDiggings : { ...byTheDiggings, purpose: { kind: 'nearTile', tile: homeHarbour.tile } };
    return buildOrSaveUp(state, data, step('buildHarbourOverseas', words.buildHarbour, action));
  }
  const rising = [homeHarbour, farHarbour].find((harbour) => isUnderConstruction(harbour));
  return rising === undefined ? null : adviceWhileUnderConstruction(state, data, rising);
}

/** A harbour goes on the shore facing the island; an airship dock, which needs no shore, by the stores its goods come from. */
function purposeOfHomeDock(state: GameState, data: GameData, islandId: IslandId, dockKind: MiningIsland['dockKind']): SitePurpose {
  const stores = mainStorehouseOf(state, data, homeIslandId);
  return dockKind === 'airshipDock' && stores !== null
    ? { kind: 'collectedBy', hubIds: [stores.id] }
    : { kind: 'nearTile', tile: state.islands[islandId]?.centreTile ?? { column: 0, row: 0 } };
}

/** Wood and stone (and grain) while the island still has to build with them, then only grain. */
function adviceOnSupplies(state: GameState, data: GameData, { islandId, words }: MiningIsland, voyage: Voyage, settling: Advice | null): Advice | null {
  if (!hasMaterialsOverseas(state, data, islandId)) {
    return adviceToShipWhatIsShort(state, data, voyage, islandId);
  }
  return adviceOnceSupplied(state, data, voyage, islandId, settling, words.shipOnlyFood) ?? adviceToLoad(data, voyage, voyage.outward, ['food'], 'loadShipOutbound', () => words.shipFood);
}

/** Beds first, so the crew can settle while the mine rises; then the mine, and whatever stops it delivering. */
function adviceToSettle(state: GameState, data: GameData, { islandId, mineKind, buildMineAdviceId, words }: MiningIsland, harbour: Building): Advice | null {
  if (homesOn(state, islandId).length === 0) {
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
