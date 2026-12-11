// The step every "build this" advice goes through: if the island cannot pay for it
// yet, the advice becomes what to do about the shortfall instead (wait for
// goods already on their way, make more of them, ship them in, or, with no
// way to make any, demolish something for a full refund). That way the
// guidance never suggests a step the player cannot take.

import type { BuildingKind, GameData, ResourceKind } from '../../game-data';
import {
  findConstructionPayer,
  isBuildingUnlocked,
  type GameState,
  type IslandId,
} from '../../simulation';
import { amountsAsList } from '../queries/affordability';
import { guidanceText, resourceWords } from '../text';
import type { Advice } from './adviceTypes';
import { step, waiting, type AdviceWith, type BuildAction } from './adviceTones';
import { demolishForRefund } from './refundAdvice';
import { adviceToShipIn } from './shippingAdvice';
// The two files call each other: a shortfall may be fixed by mending a producer, and mending one may need a build.
import { adviceForProducer } from './producerAdvice';
import { suggestedSites } from './siteSuggestions';
import {
  buildingsOfKind,
  homeIslandId,
  mainStorehouseOf,
  producerKindsOf,
  workingProducers,
} from './islandFacts';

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
  return adviceForShortage(state, data, advice.action.buildingKind, advice.action.islandId, firstShortage.resource, firstShortage.amount);
}

function withASiteThatExists(state: GameState, data: GameData, advice: AdviceWith<BuildAction>): AdviceWith<BuildAction> {
  const purpose = advice.action.purpose;
  if (purpose.kind !== 'collectedBy' || suggestedSites(state, data, advice.action).length > 0) {
    return advice;
  }
  const [mainServerId, ...otherServerIds] = purpose.serverIds;
  const mainServer = mainServerId === undefined ? undefined : state.buildings[mainServerId];
  if (mainServer === undefined) {
    return advice;
  }
  // Reaching the main server alone is the next best thing; failing that, as near it as can be.
  const fallback: BuildAction['purpose'] =
    otherServerIds.length > 0 ? { kind: 'collectedBy', serverIds: [mainServer.id] } : { kind: 'nearTile', tile: mainServer.tile };
  return withASiteThatExists(state, data, { ...advice, action: { ...advice.action, purpose: fallback } });
}

function adviceForShortage(
  state: GameState,
  data: GameData,
  wantedKind: BuildingKind,
  islandId: IslandId,
  resource: ResourceKind,
  amount: number,
): Advice {
  const wantedName = data.buildings[wantedKind].displayName;
  const goods = resourceWords(data, resource);
  if (islandId !== homeIslandId) {
    return shortageOverseas(state, data, islandId, resource, wantedName);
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

/** Nothing on the island makes the goods: mend or build a producer, or, if even that is out of reach, get a refund. */
function adviceToMakeMore(state: GameState, data: GameData, islandId: IslandId, resource: ResourceKind, wantedName: string): Advice {
  const producerKind = producerKindFor(data, resource);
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
  const unfinishedProducer = buildingsOfKind(state, islandId, producerKind)[0];
  // One stands already but does not deliver: fixing it is quicker than building another.
  const fixForUnfinished = unfinishedProducer === undefined ? null : adviceForProducer(state, data, unfinishedProducer);
  if (fixForUnfinished !== null) {
    return fixForUnfinished;
  }
  if (!isBuildingUnlocked(state, data, producerKind) || storehouse === null) {
    return waiting('savingUp', guidanceText.noWayToMakeYet(goods, wantedName));
  }
  const producerAction: BuildAction = {
    kind: 'build',
    buildingKind: producerKind,
    islandId,
    purpose: { kind: 'collectedBy', serverIds: [storehouse.id] },
  };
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

/** Overseas, goods come by ship: make sure the ship loads them, then wait. */
function shortageOverseas(state: GameState, data: GameData, islandId: IslandId, resource: ResourceKind, wantedName: string): Advice {
  const goods = resourceWords(data, resource);
  return adviceToShipIn(state, data, islandId, resource, {
    toLoad: guidanceText.addToShipLoad(goods, wantedName),
    onItsWay: guidanceText.shipBringsSupplies(goods, wantedName),
  });
}
