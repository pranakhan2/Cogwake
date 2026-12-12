// How the debug window reads and names the transport parts of the GameState:
// each island's railway (its stations and trains), the carts and the works
// under way. Like stateAccess, every read tolerates a record that is missing
// (a state from before the system existed), so a table never throws.

import type { Cart, GameState, Railway, RailwayStation, Train, Works } from '../../simulation';
import { buildingLabelById, buildingWithId, shortId } from './stateAccess';

export interface StationOnRailway {
  readonly railway: Railway;
  readonly station: RailwayStation;
}

export interface TrainOnRailway {
  readonly railway: Railway;
  readonly train: Train;
}

export function railwaysOf(state: GameState): Railway[] {
  return Object.values(state.railways ?? {});
}

export function stationsOf(state: GameState): StationOnRailway[] {
  return railwaysOf(state).flatMap((railway) => Object.values(railway.stations).map((station) => ({ railway, station })));
}

export function trainsOf(state: GameState): TrainOnRailway[] {
  return railwaysOf(state).flatMap((railway) => Object.values(railway.trains).map((train) => ({ railway, train })));
}

export function cartsOf(state: GameState): Cart[] {
  return Object.values(state.carts?.carts ?? {}).sort((first, second) => (first.id < second.id ? -1 : 1));
}

export function worksOf(state: GameState): Works[] {
  return Object.values(state.works ?? {});
}

export function stationWithId(state: GameState, stationId: string): StationOnRailway | null {
  for (const railway of railwaysOf(state)) {
    const station = railway.stations[stationId];
    if (station !== undefined) {
      return { railway, station };
    }
  }
  return null;
}

/** "station #9". */
export function stationLabel(stationId: string): string {
  return `station ${shortId(stationId)}`;
}

/** "train #3". */
export function trainLabel(trainId: string): string {
  return `train ${shortId(trainId)}`;
}

/** "track works #12". */
export function worksLabel(works: Works): string {
  return `${works.kind} works ${shortId(works.id)}`;
}

/**
 * What the debug window calls any place goods or carts go: a building
 * ("quarry #12"), a station ("station #9"), or the id itself if it is gone.
 */
export function placeLabel(state: GameState, placeId: string): string {
  if (buildingWithId(state, placeId) !== null) {
    return buildingLabelById(state, placeId);
  }
  return stationWithId(state, placeId) !== null ? stationLabel(placeId) : `${shortId(placeId)} (gone)`;
}

/** "cart 2 of depot #1": carts are numbered within their home, so the home is part of the name. */
export function cartLabel(state: GameState, cart: Cart): string {
  const number = /cart-(\d+)$/.exec(cart.id)?.[1] ?? cart.id;
  return `cart ${number} of ${placeLabel(state, cart.homePlaceId)}`;
}

/** The workplace a worker is employed at, building or works, as the debug window names it. */
export function workplaceLabel(state: GameState, workplaceId: string): string {
  const works = state.works?.[workplaceId];
  return works === undefined ? buildingLabelById(state, workplaceId) : worksLabel(works);
}

/** A cart is idle when it stands at home with no job; anything else is busy. */
export function isCartIdle(cart: Cart): boolean {
  return cart.job === null && cart.leg === null;
}
