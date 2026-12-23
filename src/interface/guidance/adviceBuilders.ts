// The step every "build this" advice goes through: if the island cannot pay for it
// yet, the advice becomes what to do about the shortfall instead (wait for
// goods already on their way, make more of them, ship them in, or, with no
// way to make any, demolish something for a full refund). That way the
// guidance never suggests a step the player cannot take.

import type { BuildingKind, GameData, ResourceAmounts, ResourceKind } from '../../game-data';
import {
  findConstructionPayer,
  isBuildingUnlocked,
  islandStorageTotals,
  hasGoodsService,
  type GameState,
  type IslandId,
  type TileCoordinate,
} from '../../simulation';
import { amountsAsList } from '../queries/affordability';
import { guidanceText, resourceWords } from '../text';
import type { Advice } from './adviceTypes';
import { step, waiting, type AdviceWith, type BuildAction } from './adviceTones';
import { demolishForRefund } from './refundAdvice';
import { adviceToShipBack, adviceToShipIn } from './shippingAdvice';
// The two files call each other: a shortfall may be fixed by mending a producer, and mending one may need a build.
import { adviceForProducer } from './producerAdvice';
import { placeTiles, suggestedSites } from './siteSuggestions';
import { isWithinCartRange } from './travelReach';
import {
  buildingsOfKind,
  hasWorkedOutItsLand,
  homeIslandId,
  mainStorehouseOf,
  producerKindsOf,
  stationsOn,
  storedOnIsland,
  storehousesOf,
  theIslandWords,
  workingProducers, vesselServing } from './islandFacts';

export { problem, step, waiting, type AdviceWith, type BuildAction } from './adviceTones';

/**
 * The advice as given if the island can pay for the building; otherwise what
 * to do about the shortfall. A building that cannot stand where its purpose
 * asks (no rock within the depot's reach, say) is suggested as near as it can
 * go instead; the advice for linking it by rail follows once it stands.
 */
export function buildOrSaveUp(state: GameState, data: GameData, wantedAdvice: AdviceWith<BuildAction>): Advice {
  const advice = withASiteThatExists(state, data, wantedAdvice);
  const payer = findConstructionPayer(state, data, advice.action.buildingKind, advice.action.islandId);
  if (payer.canPay) {
    return advice;
  }
  const [firstShortage] = amountsAsList(payer.shortfall, data);
  if (firstShortage === undefined) {
    return advice;
  }
  // A harbour or airship dock on an island with no storehouse yet is paid for from home: the shortage is home's.
  const { buildingKind, islandId } = advice.action;
  const shortOn = data.buildings[buildingKind].berths !== undefined && storehousesOf(state, data, islandId).length === 0 ? homeIslandId : islandId;
  return adviceForShortage(state, data, data.buildings[buildingKind].displayName, shortOn, firstShortage.resource, firstShortage.amount);
}

/**
 * The same for anything else the stores pay for (track, a station, a
 * train): the advice if the island's stores cover the cost, otherwise what
 * to do about the first thing they are short of.
 */
export function payOrSaveUp(state: GameState, data: GameData, advice: Advice, wantedName: string, islandId: IslandId, cost: ResourceAmounts): Advice {
  const stored = islandStorageTotals(state, data, islandId);
  const shortfall: ResourceAmounts = {};
  for (const resource of data.resourceKinds) {
    const missing = (cost[resource] ?? 0) - (stored[resource] ?? 0);
    if (missing > 0) {
      shortfall[resource] = missing;
    }
  }
  const [firstShortage] = amountsAsList(shortfall, data);
  return firstShortage === undefined ? advice : adviceForShortage(state, data, wantedName, islandId, firstShortage.resource, firstShortage.amount);
}

function withASiteThatExists(state: GameState, data: GameData, advice: AdviceWith<BuildAction>): AdviceWith<BuildAction> {
  const withPurpose = (purpose: BuildAction['purpose']): AdviceWith<BuildAction> => ({ ...advice, action: { ...advice.action, purpose } });
  const choices: FallbackPurpose[] = [{ purpose: advice.action.purpose, takes: () => true }, ...fallbackPurposes(state, data, advice.action.purpose)];
  const chosen = choices.find((choice, index) => {
    const [bestSite] = suggestedSites(state, data, withPurpose(choice.purpose).action);
    return index === choices.length - 1 || (bestSite !== undefined && choice.takes(bestSite));
  });
  return chosen === undefined || chosen.purpose === advice.action.purpose ? advice : withPurpose(chosen.purpose);
}

/** A purpose to fall back on, taken only if its best site passes the test. */
interface FallbackPurpose {
  readonly purpose: BuildAction['purpose'];
  readonly takes: (bestSite: TileCoordinate) => boolean;
}

/**
 * The next best purposes, in order, for a building that must be collected
 * by hubs: reaching the main hub alone; as near the hub as can be, first
 * where the hub's carts still reach (with no seconds in hand), then
 * whatever the reach, sites carts can get to at all first (they long-haul
 * its goods; the advice to collect it sooner follows once it stands).
 */
function fallbackPurposes(state: GameState, data: GameData, purpose: BuildAction['purpose']): FallbackPurpose[] {
  if (purpose.kind !== 'collectedBy') {
    return [];
  }
  const [mainHubId, ...otherHubIds] = purpose.hubIds;
  const [mainHubTile] = mainHubId === undefined ? [] : placeTiles(state, [mainHubId]);
  if (mainHubId === undefined || mainHubTile === undefined) {
    return [];
  }
  const nearTheHub: BuildAction['purpose'] = { kind: 'nearTile', tile: mainHubTile };
  return [
    ...(otherHubIds.length > 0 ? [{ purpose: { kind: 'collectedBy', hubIds: [mainHubId] } as const, takes: () => true }] : []),
    { purpose: nearTheHub, takes: (site) => isWithinCartRange(state, data, mainHubTile, site) },
    { purpose: nearTheHub, takes: () => true },
  ];
}

/** Goods trains route themselves to every station on their railway, so one is enough. */
function hasTrainCalling(state: GameState, data: GameData, stationId: string): boolean {
  return Object.values(state.railways).some((railway) => railway.stations[stationId] !== undefined && hasGoodsService(railway, data.railway));
}

function adviceForShortage(state: GameState, data: GameData, wantedName: string, islandId: IslandId, resource: ResourceKind, amount: number): Advice {
  const goods = resourceWords(data, resource);
  if (islandId !== homeIslandId) {
    return shortageOverseas(state, data, islandId, resource, wantedName, amount);
  }
  if (workingProducers(state, data, islandId, producerKindFor(data, resource)).length > 0) {
    return waiting('savingUp', guidanceText.savingUp(wantedName, amount, goods));
  }
  return adviceToMakeMore(state, data, islandId, resource, wantedName);
}

/** Wood comes from lumber camps, stone from quarries, and so on. */
function producerKindFor(data: GameData, resource: ResourceKind): BuildingKind {
  return producerKindsOf(data, resource)[0] ?? 'lumberCamp';
}

/**
 * Goods whose shortfall is being worked out right now. Mending a producer can
 * itself need a build short of the same goods (a lumber camp needs a cottage,
 * the cottage needs wood): such a loop means the island is stuck, and the way
 * out is a refund, not more of the same advice.
 */
const shortagesBeingWorkedOut = new Set<ResourceKind>();

/**
 * Nothing on the island makes the goods: ship them back from overseas if
 * they went there, else mend or build a producer, or, if even that is out
 * of reach, get a refund.
 */
function adviceToMakeMore(state: GameState, data: GameData, islandId: IslandId, resource: ResourceKind, wantedName: string): Advice {
  const producerKind = producerKindFor(data, resource);
  const shippedHome = adviceToShipBack(state, data, islandId, resource, wantedName);
  if (shippedHome !== null) {
    return shippedHome;
  }
  if (shortagesBeingWorkedOut.has(resource)) {
    return demolishForRefund(state, data, islandId, producerKind);
  }
  shortagesBeingWorkedOut.add(resource);
  try {
    return adviceToMendOrBuildProducer(state, data, islandId, resource, wantedName);
  } finally {
    shortagesBeingWorkedOut.delete(resource);
  }
}

function adviceToMendOrBuildProducer(
  state: GameState,
  data: GameData,
  islandId: IslandId,
  resource: ResourceKind,
  wantedName: string,
): Advice {
  const producerKind = producerKindFor(data, resource);
  const goods = resourceWords(data, resource);
  const storehouse = mainStorehouseOf(state, data, islandId);
  const unfinishedProducer = buildingsOfKind(state, islandId, producerKind).find((producer) => !hasWorkedOutItsLand(state, producer));
  // One stands already but does not deliver: fixing it is quicker than building another
  // (unless it has worked out its land, when only a new one on fresh ground helps).
  const fixForUnfinished = unfinishedProducer === undefined ? null : adviceForProducer(state, data, unfinishedProducer);
  if (fixForUnfinished !== null) {
    return fixForUnfinished;
  }
  if (!isBuildingUnlocked(state, data, producerKind) || storehouse === null) {
    return waiting('savingUp', guidanceText.noWayToMakeYet(goods, wantedName));
  }
  // Collected by the depot if anywhere is free in its reach; failing that, by a station the trains call at.
  const collectedBy = (hubId: string): BuildAction => ({ kind: 'build', buildingKind: producerKind, islandId, purpose: { kind: 'collectedBy', hubIds: [hubId] } });
  const hubIds = [storehouse.id, ...stationsOn(state, islandId).filter((station) => hasTrainCalling(state, data, station.id)).map((station) => station.id)];
  const producerAction = hubIds.map(collectedBy).find((action) => suggestedSites(state, data, action).length > 0) ?? collectedBy(storehouse.id);
  const payer = findConstructionPayer(state, data, producerKind, islandId);
  if (!payer.canPay) {
    return demolishForRefund(state, data, islandId, producerKind);
  }
  return withASiteThatExists(
    state,
    data,
    step('buildProducerForShortfall', guidanceText.buildProducerFor(data.buildings[producerKind].displayName, goods, wantedName), producerAction),
  );
}

/** Overseas, goods come by ship: make sure the ship loads them, then wait; if home has none to ship, home must make them first. */
function shortageOverseas(state: GameState, data: GameData, islandId: IslandId, resource: ResourceKind, wantedName: string, amount: number): Advice {
  if (storedOnIsland(state, data, homeIslandId, resource) < 1) {
    return adviceForShortage(state, data, wantedName, homeIslandId, resource, amount);
  }
  const goods = resourceWords(data, resource);
  return adviceToShipIn(state, data, islandId, resource, {
    toLoad: guidanceText.addToShipLoad(theIslandWords(state, islandId), goods, wantedName, vesselServing(state, data, islandId)),
    onItsWay: guidanceText.shipBringsSupplies(goods, wantedName, vesselServing(state, data, islandId)),
  });
}
