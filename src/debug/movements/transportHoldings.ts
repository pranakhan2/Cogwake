// The holders of goods that are not buildings, for the holdings snapshot:
// stations (yard and platform together), trains (one holder per destination station, and an
// empty one for the train itself, whose purchase and refits explain their price),
// carts, ships, and works (which hold nothing, but whose appearing explains
// a payment, and whose disappearing a refund).

import type { ResourceAmounts } from '../../game-data';
import { goodsAtStation, type Cart, type GameState, type LoopTrain } from '../../simulation';
import { worksSiteTile } from '../state/simulationQueries';
import { buildingWithId, seaRoutesOf, shortId } from '../state/stateAccess';
import { cartLabel, cartsOf, stationLabel, stationsOf, trainLabel, trainsOf, worksLabel, worksOf } from '../state/transportAccess';
import type { HolderSnapshot } from './holdingsSnapshot';

/** What every holder that is not a producer or a cottage has in common. */
const nothingToExplain = { production: null, fedSecondsRemaining: null } as const;
/** Holders that come with the world rather than being bought. */
const notBought = { ...nothingToExplain, purchase: null } as const;

export function stationHoldings(state: GameState): HolderSnapshot[] {
  return stationsOf(state).map(({ railway, station }) => ({
    key: station.id,
    role: 'station' as const,
    label: stationLabel(station.id),
    islandId: railway.islandId,
    buildingId: null,
    tile: station.tile,
    amounts: goodsAtStation(station),
    partnerKeys: [],
    ...notBought,
  }));
}

/**
 * One holder per destination station, keyed "loopTrain-3>loopStation-9", so
 * each load shows where it is going; and the train itself, holding nothing.
 */
export function trainHoldings(state: GameState): HolderSnapshot[] {
  return trainsOf(state).flatMap(({ railway, train }) => {
    const common = {
      role: 'train' as const,
      islandId: railway.islandId,
      buildingId: null,
      tile: train.trail.tiles[0] ?? null,
      partnerKeys: train.activity.kind === 'atStation' ? [train.activity.stationId] : [],
      ...nothingToExplain,
    };
    const itself = { ...common, key: train.id, label: trainLabel(train.id), amounts: {}, purchase: `locomotive+${train.wagons.join('+')}` };
    const cars = [...cargoByDestination(train)].map(([destinationId, amounts]) => ({
      ...common,
      key: `${train.id}>${destinationId}`,
      label: `${trainLabel(train.id)} for ${stationLabel(destinationId)}`,
      amounts,
      purchase: null,
    }));
    return [itself, ...cars];
  });
}

/** Goods aboard by the station they are for; goods whose station was removed are keyed 'nextCall'. */
function cargoByDestination(train: LoopTrain): Map<string, ResourceAmounts> {
  const amountsByDestination = new Map<string, ResourceAmounts>();
  for (const load of train.goods) {
    const destinationId = load.toStationId ?? 'nextCall';
    const amounts = amountsByDestination.get(destinationId) ?? {};
    amounts[load.resource] = (amounts[load.resource] ?? 0) + load.amount;
    amountsByDestination.set(destinationId, amounts);
  }
  return amountsByDestination;
}

/** One holder per cart, loaded or not, so a cart emptied this tick is still there to compare. */
export function cartHoldings(state: GameState): HolderSnapshot[] {
  return cartsOf(state).map((cart) => ({
    key: cart.id,
    role: 'cart' as const,
    label: cartLabel(state, cart),
    islandId: cart.islandId,
    buildingId: null,
    tile: cart.tile,
    amounts: cart.load === null ? {} : { [cart.load.resource]: cart.load.amount },
    partnerKeys: cartPartners(cart),
    ...notBought,
  }));
}

function cartPartners(cart: Cart): string[] {
  return cart.job === null ? [cart.homePlaceId] : [cart.homePlaceId, cart.job.pickupPlaceId, cart.job.dropoffPlaceId];
}

export function shipHoldings(state: GameState): HolderSnapshot[] {
  return seaRoutesOf(state).map((route) => {
    const ship = route.ship;
    const dockedHarbour = buildingWithId(state, ship?.dockedAt?.harbourId);
    const sailingTowardsId = ship?.travelDirection === 'return' ? route.originHarbourId : route.destinationHarbourId;
    return {
      key: route.id,
      role: 'ship' as const,
      label: `ship ${shortId(route.id)} bound for harbour ${shortId(sailingTowardsId)}`,
      islandId: dockedHarbour?.islandId ?? null,
      buildingId: dockedHarbour?.id ?? null,
      tile: null,
      amounts: { ...(ship?.cargo ?? {}) },
      partnerKeys: dockedHarbour === null ? [] : [dockedHarbour.id],
      ...notBought,
    };
  });
}

/** Works hold no goods; they are listed so a new works explains its payment and a cancelled one its refund. */
export function worksHoldings(state: GameState): HolderSnapshot[] {
  return worksOf(state).map((works) => ({
    key: works.id,
    role: 'works' as const,
    label: worksLabel(works),
    islandId: works.paidByIslandId,
    buildingId: null,
    tile: worksSiteTile(state, works),
    amounts: {},
    partnerKeys: [],
    ...nothingToExplain,
    purchase: 'works',
  }));
}
