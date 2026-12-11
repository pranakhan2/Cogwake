// Loading and unloading trains at stations: the automatic cargo rules of
// GAME_DESIGN.md section 8, with the player's per-train orders on top. See
// travel/stationDemand for a station's consumer target and storehouse access.
//
// Unloading, on arrival: every load bound for this station (or for a
// station removed meanwhile) goes onto the platform as far as it has room,
// except goods the player told the train to leave aboard here. What does not
// fit stays aboard for a later call. Carts take it on from the platform.
//
// Loading, just before departure, only for the stations the train calls at
// on its way round (stationsAhead), nearest first, up to its goods capacity:
// 1. Goods the player told it to load here, whatever anyone asks, bound for
//    the nearest station ahead with storehouse access.
// 2. Consumer supplies: for each station ahead below its consumer target of
//    a good (counting goods already aboard for it), the difference, as far as
//    its platform has room; loaded in rounds of at most loadingRoundUnits of
//    each good, so one plentiful good never takes every wagon.
// 3. Producer output: whatever is left on the platform beyond this station's
//    own target goes to the stations ahead with storehouse access, nearest
//    first, as far as their platforms have room.
// Goods the player told the train not to load here are never loaded. This
// station always keeps its own consumer target, so nothing it was sent is
// carried off again.

import type { GameData, ResourceKind } from '../../game-data';
import { amountOf } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { cargoAboardUnits, cargoCapacityOf, cargoOrdersAt, mayLoadAt, mayUnloadAt, recordCargoDelivered } from '../railway/cargoInterface';
import type { Railway, RailwayStation, RailwayStationId, Train } from '../railway/railwayState';
import type { CartPlace } from '../roads/cartPlaces';
import type { CartView } from '../roads/cartReach';
import { consumerTargetAt, hasStorehouseAccess } from '../travel/stationDemand';

/** Amounts smaller than this are rounding left-overs, not goods. */
const negligibleAmount = 1e-9;

export function unloadCargoAt(state: GameState, data: GameData, railway: Railway, train: Train, station: RailwayStation): void {
  let delivered = 0;
  for (const load of train.cargo) {
    const isForHere = load.destinationStationId === station.id || railway.stations[load.destinationStationId] === undefined;
    if (!isForHere || !mayUnloadAt(train, station.id, load.resource)) {
      continue;
    }
    const putDown = Math.min(load.amount, roomOnPlatform(data, station, load.resource));
    station.storage[load.resource] = amountOf(station.storage, load.resource) + putDown;
    load.amount -= putDown;
    delivered += putDown;
  }
  train.cargo = train.cargo.filter((load) => load.amount > negligibleAmount);
  if (delivered > 0) {
    recordCargoDelivered(railway, delivered);
    state.statistics.cargoUnitsDeliveredByTrain += delivered;
    if (railway.mainLine.isLoop) {
      state.statistics.trainDeliveriesAroundLoops += delivered;
    }
  }
}

/** What the train loads here, given the stations it calls at next in order. */
export function loadCargoAt(
  state: GameState,
  data: GameData,
  view: CartView,
  train: Train,
  station: RailwayStation,
  stationIdsAhead: readonly RailwayStationId[],
): void {
  const here = view.placeById.get(station.id);
  const ahead = stationIdsAhead
    .filter((id) => id !== station.id)
    .map((id) => view.placeById.get(id))
    .filter((place): place is CartPlace => place !== undefined);
  if (here === undefined || ahead.length === 0) {
    return;
  }
  const loader = new Loader(state, data, view, train, here);
  const withStorehouse = ahead.filter((place) => hasStorehouseAccess(view, place));
  for (const resource of cargoOrdersAt(train, station.id).mustLoad) {
    const destination = withStorehouse[0] ?? ahead[0];
    if (destination !== undefined) {
      loader.load(resource, destination, amountOf(station.storage, resource));
    }
  }
  // What the stations ahead are short of, a round at a time, so every good gets its share of the wagons.
  for (let loadedThisRound = true; loadedThisRound; ) {
    loadedThisRound = false;
    for (const destination of ahead) {
      for (const resource of data.resourceKinds) {
        const short = loader.targetAt(destination, resource) - amountOf(destination.storage, resource) - loader.aboardFor(destination, resource);
        const loaded = loader.load(resource, destination, Math.min(short, loader.surplusHere(resource), data.railway.loadingRoundUnits));
        loadedThisRound = loadedThisRound || loaded > 0;
      }
    }
  }
  for (const destination of withStorehouse) {
    for (const resource of data.resourceKinds) {
      loader.load(resource, destination, loader.surplusHere(resource));
    }
  }
}

/** One station's loading of one train: remembers targets worked out once. */
class Loader {
  private readonly targets = new Map<string, number>();

  constructor(
    private readonly state: GameState,
    private readonly data: GameData,
    private readonly view: CartView,
    private readonly train: Train,
    private readonly here: CartPlace,
  ) {}

  targetAt(station: CartPlace, resource: ResourceKind): number {
    const key = `${station.id}/${resource}`;
    const known = this.targets.get(key);
    if (known !== undefined) {
      return known;
    }
    const target = consumerTargetAt(this.state, this.data, this.view, station, resource);
    this.targets.set(key, target);
    return target;
  }

  /** Platform goods free to leave: all beyond this station's own consumer target. */
  surplusHere(resource: ResourceKind): number {
    return Math.max(0, amountOf(this.here.storage, resource) - this.targetAt(this.here, resource));
  }

  aboardFor(destination: CartPlace, resource: ResourceKind): number {
    return this.train.cargo
      .filter((load) => load.resource === resource && load.destinationStationId === destination.id)
      .reduce((total, load) => total + load.amount, 0);
  }

  /** Loads up to `wanted` from the platform for the destination, within room there, capacity and the orders; returns the amount loaded. */
  load(resource: ResourceKind, destination: CartPlace, wanted: number): number {
    if (!mayLoadAt(this.train, this.here.id, resource)) {
      return 0;
    }
    const roomThere = destination.capacityPerResource - amountOf(destination.storage, resource) - this.aboardFor(destination, resource);
    const spare = cargoCapacityOf(this.train, this.data.railway) - cargoAboardUnits(this.train);
    const amount = Math.min(wanted, roomThere, spare, amountOf(this.here.storage, resource));
    if (amount <= negligibleAmount) {
      return 0;
    }
    this.here.storage[resource] = amountOf(this.here.storage, resource) - amount;
    const existing = this.train.cargo.find((load) => load.resource === resource && load.destinationStationId === destination.id);
    if (existing !== undefined) {
      existing.amount += amount;
    } else {
      this.train.cargo.push({ resource, amount, destinationStationId: destination.id });
    }
    return amount;
  }
}

function roomOnPlatform(data: GameData, station: RailwayStation, resource: ResourceKind): number {
  return Math.max(0, data.railway.stationPlatformCapacityPerResource - amountOf(station.storage, resource));
}
