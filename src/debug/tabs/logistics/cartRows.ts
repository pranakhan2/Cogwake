// Rows for the logistics tab's cart sections: one per hub (storehouse or
// station) with how many of its carts are idle or busy and what they reach,
// and one per cart with its job, its load, where it goes and what it is
// doing now.

import type { GameData, ResourceAmounts } from '../../../game-data';
import type { Cart, CartPlace, GameState, TileCoordinate } from '../../../simulation';
import { formatAmount } from '../../movements/formatMovement';
import { cartViewOf, placesServedBy, totalSeconds } from '../../state/simulationQueries';
import { islandNameOf } from '../../state/stateAccess';
import { cartLabel, cartsOf, placeLabel } from '../../state/transportAccess';
import { countOf } from '../../state/wording';
import { cartCountText } from './railwayRows';
import { amountsText } from './seaRouteRows';

export interface CartHubRow {
  readonly hubId: string;
  readonly tile: TileCoordinate;
  readonly hub: string;
  readonly island: string;
  readonly carts: string;
  readonly reach: string;
  readonly outputWaiting: string;
}

export function cartHubRows(state: GameState, data: GameData, islandFilter: string): CartHubRow[] {
  const view = cartViewOf(state, data);
  return view.hubs
    .filter((hub) => islandFilter === 'all' || hub.islandId === islandFilter)
    .map((hub) => {
      const served = placesServedBy(view, hub);
      const farthest = served[served.length - 1];
      return {
        hubId: hub.id,
        tile: hub.tile,
        hub: placeLabel(state, hub.id),
        island: islandNameOf(state, hub.islandId),
        carts: cartCountText(state, hub.id),
        reach: farthest === undefined ? 'reaches nothing' : `${countOf(served.length, 'place')}, farthest ${farthest.tripSeconds.toFixed(0)}s`,
        outputWaiting: outputWaitingText(state, served.map((entry) => entry.place)),
      };
    });
}

/** Producer output standing in the hub's reach, waiting to be fetched: "lumberCamp #4: 5 wood". */
function outputWaitingText(state: GameState, places: readonly CartPlace[]): string {
  const waiting = places
    .filter((place) => place.role === 'workplace')
    .map((place) => ({ place, output: outputHeldAt(place) }))
    .filter((entry) => Object.keys(entry.output).length > 0);
  return waiting.map((entry) => `${placeLabel(state, entry.place.id)}: ${amountsText(entry.output)}`).join('; ') || '—';
}

/** The goods a producer offers that it is holding now. */
export function outputHeldAt(place: CartPlace): ResourceAmounts {
  const held: ResourceAmounts = {};
  for (const resource of place.offers) {
    const amount = place.storage[resource] ?? 0;
    if (amount > 0) {
      held[resource] = amount;
    }
  }
  return held;
}

export interface CartRow {
  readonly cartId: string;
  readonly tile: TileCoordinate;
  readonly cart: string;
  readonly hub: string;
  readonly job: string;
  readonly load: string;
  readonly route: string;
  readonly state: string;
}

export function cartRows(state: GameState, islandFilter: string): CartRow[] {
  return cartsOf(state)
    .filter((cart) => islandFilter === 'all' || cart.islandId === islandFilter)
    .map((cart) => ({
      cartId: cart.id,
      tile: cart.tile,
      cart: cartLabel(state, cart),
      hub: placeLabel(state, cart.homePlaceId),
      job: cart.job === null ? 'none' : `${cart.job.kind} ${formatAmount(cart.job.amount)} ${cart.job.resource} for ${placeLabel(state, cart.job.servedPlaceId)}`,
      load: cart.load === null ? 'empty' : `${formatAmount(cart.load.amount)} ${cart.load.resource}`,
      route: cart.job === null ? '—' : `${placeLabel(state, cart.job.pickupPlaceId)} → ${placeLabel(state, cart.job.dropoffPlaceId)}`,
      state: cartStateText(state, cart),
    }));
}

function cartStateText(state: GameState, cart: Cart): string {
  const leg = cart.leg;
  if (leg === null) {
    return cart.job === null ? 'idle at home' : 'standing, about to set out';
  }
  return `heading to ${placeLabel(state, leg.toPlaceId)}, ${leg.secondsAlong.toFixed(1)}/${totalSeconds(leg.path).toFixed(1)} s`;
}
