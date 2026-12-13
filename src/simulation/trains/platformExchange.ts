// Between carts and trains at each station: the automatic cargo rules of
// GAME_DESIGN.md section 8 on the loop railway, where trains route
// themselves by supply and demand (docs/LOOP_RAILWAY.md).
//
// A station's yard (station.storage) is what carts work with: goods trains
// set down there, and goods carts bring. Every tick, for each station:
//
// - its wants are what the consumers it serves are short of, up to its
//   consumer target (see travel/stationDemand); a station with a storehouse
//   in cart reach also takes, beyond that, whatever fits in its yard, for
//   carts to carry into island storage. Trains bring goods to the stations
//   that want them first, and only what none wants to those taking it for
//   storage.
// - goods in its yard beyond its own consumer target go onto the platform
//   for any station that wants them: all of it at a station with no
//   storehouse in reach (producer output, carried towards storage), and at
//   one with a storehouse only as much as other stations are still short of
//   (supplies from island storage), so goods never shuttle between stores.

import type { GameData, ResourceAmounts, ResourceKind } from '../../game-data';
import { addAmounts, amountOf } from '../economy/resourceAmounts';
import type { GameState } from '../GameState';
import { addGoodsToPlatform, setStationWants, type LoopRailway, type LoopStation, type LoopStationId } from '../loopRailway';
import type { CartView } from '../roads/cartReach';
import { consumerTargetAt, hasStorehouseAccess } from '../travel/stationDemand';

/** Amounts smaller than this are rounding left-overs, not goods. */
const negligibleAmount = 1e-9;

interface StationNeeds {
  readonly station: LoopStation;
  readonly targets: ResourceAmounts;
  readonly shortages: ResourceAmounts;
  readonly hasStorehouse: boolean;
}

export function exchangeAtPlatforms(state: GameState, data: GameData, view: CartView, railway: LoopRailway): void {
  const needs = Object.values(railway.stations)
    .map((station) => needsOf(state, data, view, station))
    .filter((entry): entry is StationNeeds => entry !== null);
  const aboardFor = goodsAboardByStation(railway);
  for (const entry of needs) {
    setStationWants(entry.station, entry.shortages, entry.hasStorehouse ? roomInYard(data, entry.station) : {});
  }
  for (const entry of needs) {
    for (const resource of data.resourceKinds) {
      const surplus = amountOf(entry.station.storage, resource) - (entry.targets[resource] ?? 0);
      const othersShort = entry.hasStorehouse ? shortElsewhere(needs, entry.station.id, resource, aboardFor) - onPlatform(entry.station, resource) : surplus;
      const amount = Math.min(surplus, othersShort);
      if (amount > negligibleAmount) {
        const accepted = addGoodsToPlatform(entry.station, resource, amount, { kind: 'anyStationWanting' }, state.tick, data.railway);
        entry.station.storage[resource] = amountOf(entry.station.storage, resource) - accepted;
      }
    }
  }
}

/** Everything at the station: in its yard and on its platform waiting for a train. */
export function goodsAtStation(station: LoopStation): ResourceAmounts {
  return station.goods.reduce<ResourceAmounts>((total, lot) => addAmounts(total, { [lot.resource]: lot.amount }), { ...station.storage });
}

function needsOf(state: GameState, data: GameData, view: CartView, station: LoopStation): StationNeeds | null {
  const place = view.placeById.get(station.id);
  if (place === undefined) {
    return null;
  }
  const targets: ResourceAmounts = {};
  const shortages: ResourceAmounts = {};
  for (const resource of data.resourceKinds) {
    const target = consumerTargetAt(state, data, view, place, resource);
    if (target > 0) {
      targets[resource] = target;
      const short = target - amountOf(station.storage, resource);
      if (short > 0) {
        shortages[resource] = short;
      }
    }
  }
  return { station, targets, shortages, hasStorehouse: hasStorehouseAccess(view, place) };
}

/** Room left in the yard for each good, for a station taking goods into island storage. */
function roomInYard(data: GameData, station: LoopStation): ResourceAmounts {
  const room: ResourceAmounts = {};
  for (const resource of data.resourceKinds) {
    room[resource] = Math.max(0, data.railway.track.stationPlatformCapacityPerResource - amountOf(station.storage, resource));
  }
  return room;
}

/** What the other stations are still short of, less what trains already carry to them. */
function shortElsewhere(needs: readonly StationNeeds[], stationId: LoopStationId, resource: ResourceKind, aboardFor: ReadonlyMap<string, number>): number {
  return needs
    .filter((entry) => entry.station.id !== stationId)
    .reduce((total, entry) => total + Math.max(0, (entry.shortages[resource] ?? 0) - (aboardFor.get(`${entry.station.id}|${resource}`) ?? 0)), 0);
}

function onPlatform(station: LoopStation, resource: ResourceKind): number {
  return station.goods.filter((lot) => lot.resource === resource).reduce((total, lot) => total + lot.amount, 0);
}

/** Goods aboard trains, per station they are bound for and good (key "station|resource"). */
function goodsAboardByStation(railway: LoopRailway): Map<string, number> {
  const aboard = new Map<string, number>();
  for (const train of Object.values(railway.trains)) {
    for (const load of train.goods) {
      if (load.toStationId !== null) {
        const key = `${load.toStationId}|${load.resource}`;
        aboard.set(key, (aboard.get(key) ?? 0) + load.amount);
      }
    }
  }
  return aboard;
}
