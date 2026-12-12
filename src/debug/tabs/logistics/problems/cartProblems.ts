// Likely problems with carts, found from producers holding at least a full
// cart load of output (carts set out only for a full load, so less waiting
// is normal): no cart reaches the producer at all; carts reach it but no
// storehouse or station in reach has room; or the hub whose turn it is to
// fetch it has every cart standing idle.

import type { GameData, ResourceKind } from '../../../../game-data';
import type { CartPlace, CartView, GameState } from '../../../../simulation';
import { hubsInReach, serviceOf } from '../../../state/simulationQueries';
import { cartsOf, isCartIdle, placeLabel } from '../../../state/transportAccess';
import { outputHeldAt } from '../cartRows';
import type { LogisticsProblem } from './logisticsProblems';

export function cartProblems(state: GameState, data: GameData, view: CartView): LogisticsProblem[] {
  const idleHubIds = hubsWithEveryCartIdle(state);
  const problems: LogisticsProblem[] = [];
  for (const producer of view.places.filter((place) => place.role === 'workplace')) {
    const waiting = fullLoadsHeldAt(producer, data.roads.carts.loadUnits);
    if (waiting.length === 0) {
      continue;
    }
    const problem = (kind: LogisticsProblem['kind'], subjectId: string, text: string): LogisticsProblem => ({
      kind,
      islandId: producer.islandId,
      subject: placeLabel(state, subjectId),
      problem: text,
      tile: view.placeById.get(subjectId)?.tile ?? null,
    });
    const goods = waiting.map((resource) => `${producer.storage[resource] ?? 0} ${resource}`).join(', ');
    if (hubsInReach(view, producer).length === 0) {
      problems.push(problem('producerUnreachable', producer.id, `no cart reaches it, so its ${goods} are never fetched; a road, or a station or storehouse nearer, would help`));
      continue;
    }
    const service = serviceOf(view, state.carts, producer);
    for (const resource of waiting) {
      const fetcher = service.collectedBy[resource] ?? null;
      if (fetcher === null) {
        problems.push(problem('outputWithNowhereToGo', producer.id, `${producer.storage[resource] ?? 0} ${resource} wait, but no storehouse or served station in cart reach has room`));
      } else if (idleHubIds.has(fetcher.hub.id)) {
        problems.push(problem('cartsIdleWhileGoodsWait', fetcher.hub.id, `every cart is idle while ${producer.storage[resource] ?? 0} ${resource} wait for it at ${placeLabel(state, producer.id)}`));
      }
    }
  }
  return problems;
}

/** Hubs that have carts and none of them doing anything. */
function hubsWithEveryCartIdle(state: GameState): Set<string> {
  const cartsByHub = new Map<string, boolean[]>();
  for (const cart of cartsOf(state)) {
    cartsByHub.set(cart.homePlaceId, [...(cartsByHub.get(cart.homePlaceId) ?? []), isCartIdle(cart)]);
  }
  return new Set([...cartsByHub].filter(([, idle]) => idle.every(Boolean)).map(([hubId]) => hubId));
}

/** The goods a producer makes of which it holds at least a cart load. */
function fullLoadsHeldAt(producer: CartPlace, cartLoadUnits: number): ResourceKind[] {
  return (Object.entries(outputHeldAt(producer)) as Array<[ResourceKind, number]>)
    .filter(([, amount]) => amount >= cartLoadUnits)
    .map(([resource]) => resource);
}
