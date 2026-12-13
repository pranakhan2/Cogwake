// Cart system: every storehouse and station keeps a few hand carts that
// fetch producers' output and deliver supplies, travelling along roads where
// they exist and slowly over open ground where they do not (GAME_DESIGN.md
// section 8, "Roads, carts and walking"). A building is served only if a
// cart reaches it within the cart range. This replaces the old collection
// radius: what the rules are lives in roads/ (cartService, cartJobs); this
// system runs them against the GameState once a tick and keeps the books:
//
// - goods carts bring into a storehouse from a producer or a station's
//   platform count as delivered to storehouses;
// - goods fetched from a producer that only a road puts within the carts'
//   reach count towards "goods brought in by road";
// - goods aboard a cart whose home was demolished go into the island's
//   storehouses (piled above their limit if need be, as with demolition).

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import type { CartView } from '../roads/cartReach';
import { advanceCarts } from '../roads/cartMovement';
import type { CartDelivery } from '../roads/cartTrips';
import { secondsPerTick } from '../SimulationSystem';
import { cartViewOf, roadlessViewOf } from '../travel/travelNetwork';
import { recordDeliveryToStorehouse } from './deliveryStatistics';
import { storeOnIsland } from './islandStorage';

export function advanceCartSystem(state: GameState, data: GameData): void {
  const view = cartViewOf(state, data);
  const islandOfCart = new Map(Object.values(state.carts.carts).map((cart) => [cart.id, cart.islandId]));
  const report = advanceCarts(view, state.carts, secondsPerTick(data));
  for (const delivery of report.deliveries) {
    keepBooksFor(state, data, view, delivery);
  }
  for (const stranded of report.strandedLoads) {
    const islandId = islandOfCart.get(stranded.cartId);
    if (islandId !== undefined) {
      storeOnIsland(state, data, islandId, { [stranded.resource]: stranded.amount });
    }
  }
}

function keepBooksFor(state: GameState, data: GameData, view: CartView, delivery: CartDelivery): void {
  const job = delivery.job;
  const dropoff = view.placeById.get(delivery.placeId);
  const bringsGoodsIn = job.kind === 'fetch' || job.kind === 'clearPlatform';
  if (dropoff?.role === 'storehouse' && bringsGoodsIn) {
    recordDeliveryToStorehouse(state, job.resource, delivery.amount);
  }
  const producer = view.placeById.get(job.pickupPlaceId);
  if (job.kind === 'fetch' && producer !== undefined && dropoff !== undefined) {
    // In the carts' usual round only thanks to the roads: a slow long haul from beyond it does not count.
    const roadless = roadlessViewOf(state, data, view.places);
    if (view.tripSeconds(dropoff, producer) !== null && roadless.tripSeconds(dropoff, producer) === null) {
      state.statistics.goodsBroughtInByRoad += delivery.amount;
    }
  }
}
