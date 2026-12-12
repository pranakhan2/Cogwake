// Likely problems with carts, found from producers holding at least a full
// cart load of output (see the interface's transportHitches, shared with the
// goal card): no cart reaches the producer at all; carts reach it but no
// storehouse or station in reach has room; or the hub whose turn it is to
// fetch it has every cart standing idle.

import type { GameData } from '../../../../game-data';
import type { CartView, GameState } from '../../../../simulation';
import { cartHitches, type CartHitch } from '../../../../interface/queries/transportHitches';
import { placeLabel } from '../../../state/transportAccess';
import type { LogisticsProblem } from './logisticsProblems';

export function cartProblems(state: GameState, data: GameData, view: CartView): LogisticsProblem[] {
  return cartHitches(state, data, view).map((hitch) => {
    const producer = view.placeById.get(hitch.producerId);
    const held = (resource: string) => producer?.storage[resource as keyof typeof producer.storage] ?? 0;
    const subjectId = hitch.kind === 'cartsIdleWhileGoodsWait' ? hitch.hubId : hitch.producerId;
    return {
      kind: hitch.kind,
      islandId: hitch.islandId,
      subject: placeLabel(state, subjectId),
      problem: problemText(state, hitch, held),
      tile: view.placeById.get(subjectId)?.tile ?? null,
    };
  });
}

function problemText(state: GameState, hitch: CartHitch, held: (resource: string) => number): string {
  switch (hitch.kind) {
    case 'producerUnreachable': {
      const goods = hitch.resources.map((resource) => `${held(resource)} ${resource}`).join(', ');
      return `no cart reaches it, so its ${goods} are never fetched; a road, or a station or storehouse nearer, would help`;
    }
    case 'outputWithNowhereToGo':
      return `${held(hitch.resource)} ${hitch.resource} wait, but no storehouse or served station in cart reach has room`;
    case 'cartsIdleWhileGoodsWait':
      return `every cart is idle while ${held(hitch.resource)} ${hitch.resource} wait for it at ${placeLabel(state, hitch.producerId)}`;
  }
}
