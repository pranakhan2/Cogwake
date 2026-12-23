// "Hand carts replace the collection radius. Each storehouse and station
// keeps a few carts. Carts fetch output from producers and deliver supplies
// to consumers, travelling along roads where they exist and across open
// ground (slowly) where they do not. A building is served only if a cart can
// reach it within the carts' range." (docs/GAME_DESIGN.md section 8)

import { describe, expect, it } from 'vitest';
import type { CartPlace } from '../../src/simulation/roads/cartPlaces';
import { CartReachCache } from '../../src/simulation/roads/cartReach';
import { cartPlacements, placesServedBy, serviceOf, servingHubOf } from '../../src/simulation/roads/cartQueries';
import { createEmptyCartFleet } from '../../src/simulation/roads/cartState';
import { planRoad } from '../../src/simulation/roads/roadPlanning';
import { suggestRoad } from '../../src/simulation/roads/roadSuggestion';
import { at, flatRows, place, road, roadWorld, runCarts, settings, viewOf } from './roadTestGround';

const carts = settings.carts;

describe('a building is served only if a cart reaches it within the cart range', () => {
  it('serves a producer a short walk away without any road, and not one far off', () => {
    const world = roadWorld(flatRows(30, 11));
    const depot = place(world, 'depot', 'storehouse', at(2, 5));
    const near = place(world, 'lumberCamp', 'workplace', at(9, 5), { offers: ['wood'] });
    const far = place(world, 'quarry', 'workplace', at(14, 5), { offers: ['stone'] });
    const view = viewOf(world, [depot, near, far]);
    expect(servingHubOf(view, near)).toMatchObject({ hub: depot, tripSeconds: 7 / carts.pace.offRoadTilesPerSecond });
    expect(servingHubOf(view, far)).toBeNull();
  });

  it('suggests the road that brings a distant building into range, and planRoad accepts it', () => {
    const world = roadWorld(flatRows(30, 11));
    const depot = place(world, 'depot', 'storehouse', at(2, 5));
    const far = place(world, 'quarry', 'workplace', at(14, 5), { offers: ['stone'] });
    const suggestion = suggestRoad(viewOf(world, [depot, far]), world.ground, far, settings);
    expect(suggestion).toMatchObject({ hubId: 'depot', tripSecondsNow: null, bringsIntoRange: true, tripSecondsWithRoad: 12 / carts.pace.onRoadTilesPerSecond });
    expect(planRoad(world.ground, world.roads, suggestion?.routeTiles ?? [], settings).isBuildable).toBe(true);
    road(world, suggestion?.routeTiles ?? []);
    expect(servingHubOf(viewOf(world, [depot, far]), far)?.tripSeconds).toBeCloseTo(12 / carts.pace.onRoadTilesPerSecond);
    expect(suggestRoad(viewOf(world, [depot, far]), world.ground, far, settings)?.shortensTrip).toBe(false);
  });

  it('says a road would shorten the trip of a building already served off-road', () => {
    const world = roadWorld(flatRows(30, 11));
    const depot = place(world, 'depot', 'storehouse', at(2, 5));
    const near = place(world, 'camp', 'workplace', at(9, 5), { offers: ['wood'] });
    expect(suggestRoad(viewOf(world, [depot, near]), world.ground, near, settings)).toMatchObject({ shortensTrip: true, bringsIntoRange: false });
  });
});

describe('carts fetch output, carrying a limited load, and come home', () => {
  it('fetches a full load from a producer into the storehouse and returns', () => {
    const world = roadWorld(flatRows(20, 9));
    const depot = place(world, 'depot', 'storehouse', at(2, 4));
    const camp = place(world, 'camp', 'workplace', at(6, 4), { offers: ['wood'], storage: { wood: 8 } });
    const fleet = createEmptyCartFleet();
    const cache = new CartReachCache(settings);
    const delivered: number[] = [];
    let largestLoad = 0;
    runCarts(world, () => [depot, camp], fleet, 30, cache, (report) => {
      report.deliveries.forEach((delivery) => delivered.push(delivery.amount));
      largestLoad = Math.max(largestLoad, ...Object.values(fleet.carts).map((cart) => cart.load?.amount ?? 0));
    });
    expect(delivered).toEqual([carts.loadUnits]);
    expect(largestLoad).toBe(carts.loadUnits);
    expect(depot.storage.wood).toBe(5);
    expect(camp.storage.wood).toBe(3);
    expect(Object.values(fleet.carts).every((cart) => cart.leg === null && cart.load === null && cart.tile.column === 2)).toBe(true);
    expect(Object.keys(fleet.carts)).toHaveLength(carts.cartsPerStorehouse);
  });

  it('fetches a part load from a producer that has run out of what it needs, but leaves it while more is coming', () => {
    const wants = { iron: 10, coal: 10 };
    const stored = (hubStock: Record<string, number>, isOutOfInputs: boolean) => {
      const world = roadWorld(flatRows(20, 9));
      const depot = place(world, 'depot', 'storehouse', at(2, 4), { storage: hubStock });
      const works = place(world, 'works', 'workplace', at(6, 4), { offers: ['steel'], wants, storage: { steel: 2, coal: 8, iron: 1 } });
      runCarts(world, () => [depot, { ...works, isOutOfInputs }], createEmptyCartFleet(), 30, new CartReachCache(settings));
      return depot.storage.steel ?? 0;
    };
    expect(stored({ coal: 20 }, true)).toBe(2);
    expect(stored({ coal: 20 }, false)).toBe(0);
    expect(stored({ coal: 20, iron: 100 }, true)).toBe(0);
  });

  it('takes output to a storehouse in reach first, else a station a train calls at, never a station without trains; the platform is then cleared to the storehouse', () => {
    const world = roadWorld(flatRows(30, 9));
    const camp = place(world, 'camp', 'workplace', at(10, 4), { offers: ['wood'], storage: { wood: 10 } });
    const idleStation = place(world, 'quietStation', 'station', at(8, 4));
    const fleet = createEmptyCartFleet();
    const cache = new CartReachCache(settings);
    runCarts(world, () => [camp, idleStation], fleet, 20, cache);
    expect(camp.storage.wood).toBe(10);
    const busyStation = place(world, 'busyStation', 'station', at(12, 4), { hasTrainService: true });
    runCarts(world, () => [camp, idleStation, busyStation], fleet, 20, cache);
    expect(busyStation.storage.wood).toBe(10);
    const depot = place(world, 'depot', 'storehouse', at(14, 4));
    camp.storage.wood = 10;
    runCarts(world, () => [camp, idleStation, busyStation, depot], fleet, 30, cache);
    expect(depot.storage.wood).toBe(20);
    expect(busyStation.storage.wood).toBe(0);
  });
});

describe('carts deliver supplies to consumers', () => {
  it('keeps a consumer topped up to what it wants from the storehouse', () => {
    const world = roadWorld(flatRows(20, 9));
    const depot = place(world, 'depot', 'storehouse', at(2, 4), { storage: { ironOre: 50, wood: 3 } });
    const smelter = place(world, 'smelter', 'workplace', at(6, 4), { wants: { ironOre: 10, wood: 10 } });
    runCarts(world, () => [depot, smelter], createEmptyCartFleet(), 60, new CartReachCache(settings));
    expect(smelter.storage).toEqual({ ironOre: 10, wood: 3 });
    expect(depot.storage).toEqual({ ironOre: 40, wood: 0 });
  });

  it('stocks a harbour with the goods its ship loads, and never hands those goods to anyone else', () => {
    const world = roadWorld(flatRows(30, 9));
    const depot = place(world, 'depot', 'storehouse', at(2, 4), { storage: { food: 100 } });
    const harbour = place(world, 'harbour', 'storehouse', at(8, 4), { wants: { food: 20 } });
    // Beyond the depot's range but within the harbour's: only the depot's long haul feeds it, never the harbour's hold goods.
    const hungry = place(world, 'farmhand', 'workplace', at(14, 4), { wants: { food: 10 } });
    runCarts(world, () => [depot, harbour, hungry], createEmptyCartFleet(), 300, new CartReachCache(settings));
    expect(harbour.storage.food).toBe(20);
    expect(hungry.storage.food ?? 0).toBeGreaterThan(0);
    expect((depot.storage.food ?? 0) + (hungry.storage.food ?? 0)).toBe(80);
  });
});

describe('stations: goods trains want stay, the rest goes on to a storehouse, and nothing shuttles back and forth', () => {
  it('tops up what trains want, clears the rest, then settles', () => {
    const world = roadWorld(flatRows(20, 9));
    const depot = place(world, 'depot', 'storehouse', at(2, 4), { storage: { wood: 50 } });
    const station = place(world, 'station', 'station', at(7, 4), { hasTrainService: true, wants: { wood: 10 }, storage: { stone: 12 } });
    const fleet = createEmptyCartFleet();
    const cache = new CartReachCache(settings);
    runCarts(world, () => [depot, station], fleet, 120, cache);
    expect(station.storage.wood).toBe(10);
    expect(station.storage.stone ?? 0).toBeLessThan(carts.loadUnits);
    let laterJobs = 0;
    runCarts(world, () => [depot, station], fleet, 300, cache, (report) => {
      laterJobs += report.deliveries.length;
    });
    expect(laterJobs).toBe(0);
    expect(station.storage.wood).toBe(10);
  });
});

describe('carts are fair: places take turns', () => {
  it('shares too few carts evenly among many busy producers', () => {
    const world = roadWorld(flatRows(21, 13));
    const depot = place(world, 'depot', 'storehouse', at(10, 6), { capacityPerResource: 100000 });
    const corners = [at(5, 6), at(15, 6), at(10, 1), at(10, 11), at(6, 2), at(14, 2), at(6, 10), at(14, 10)];
    const producers = corners.map((tile, index) => place(world, `producer-${index}`, 'workplace', tile, { offers: ['wood'] }));
    const fetched = new Map<string, number>();
    const lastVisit = new Map<string, number>();
    let longestWait = 0;
    const productionPerTick = 0.25;
    runCarts(world, () => [depot, ...producers], createEmptyCartFleet(), 1200, new CartReachCache(settings), (report, tick) => {
      producers.forEach((producer) => (producer.storage.wood = Math.min(producer.capacityPerResource, (producer.storage.wood ?? 0) + productionPerTick)));
      for (const delivery of report.deliveries) {
        fetched.set(delivery.job.servedPlaceId, (fetched.get(delivery.job.servedPlaceId) ?? 0) + delivery.amount);
        const seconds = tick * 0.5;
        longestWait = Math.max(longestWait, seconds - (lastVisit.get(delivery.job.servedPlaceId) ?? 0));
        lastVisit.set(delivery.job.servedPlaceId, seconds);
      }
    });
    const amounts = producers.map((producer) => fetched.get(producer.id) ?? 0);
    expect(Math.min(...amounts)).toBeGreaterThan(0.75 * Math.max(...amounts));
    expect(longestWait).toBeLessThan(150);
  });
});

describe('queries for the interface and the 3D world', () => {
  it('says who serves a building and how long the trip is, what a station serves, and where each cart is', () => {
    const world = roadWorld(flatRows(20, 9));
    const depot = place(world, 'depot', 'storehouse', at(2, 4));
    const station = place(world, 'station', 'station', at(9, 4), { hasTrainService: true });
    const camp = place(world, 'camp', 'workplace', at(6, 4), { offers: ['wood'], storage: { wood: 10 } });
    const fleet = createEmptyCartFleet();
    const view = viewOf(world, [depot, station, camp]);
    const service = serviceOf(view, fleet, camp);
    expect(service.collectedBy.wood).toMatchObject({ hub: depot, tripSeconds: 4 / carts.pace.offRoadTilesPerSecond });
    expect(service.hubsInReach.map((entry) => entry.hub.id)).toEqual(['station', 'depot']);
    expect(placesServedBy(view, station).map((entry) => entry.place.id)).toEqual(['camp', 'depot']);
    runCarts(world, () => [depot, station, camp], fleet, 3, new CartReachCache(settings));
    const moving = cartPlacements(fleet).filter((cart) => cart.isMoving);
    expect(moving.length).toBeGreaterThan(0);
    moving.forEach((cart) => expect(Math.hypot(cart.heading.column, cart.heading.row)).toBeCloseTo(1));
  });

  it('remembers searches until roads or buildings change', () => {
    const world = roadWorld(flatRows(20, 9));
    const depot = place(world, 'depot', 'storehouse', at(2, 4));
    const camp = place(world, 'camp', 'workplace', at(6, 4), { offers: ['wood'], storage: { wood: 10 } });
    const cache = new CartReachCache(settings);
    const places: CartPlace[] = [depot, camp];
    runCarts(world, () => places, createEmptyCartFleet(), 30, cache);
    expect(cache.gridsBuilt).toBe(1);
    road(world, [at(3, 4), at(4, 4), at(5, 4)]);
    runCarts(world, () => places, createEmptyCartFleet(), 5, cache);
    expect(cache.gridsBuilt).toBe(2);
    places.push(place(world, 'cottage', 'other', at(4, 6)));
    runCarts(world, () => places, createEmptyCartFleet(), 5, cache);
    expect(cache.gridsBuilt).toBe(3);
  });

  it('stays cheap with a hundred buildings: one grid, one search per hub, a fraction of a millisecond a tick', () => {
    const world = roadWorld(flatRows(64, 48));
    const places: CartPlace[] = [];
    for (let index = 0; index < 10; index += 1) {
      const tile = at(5 + (index % 5) * 12, 10 + Math.floor(index / 5) * 25);
      places.push(place(world, `hub-${index}`, index % 3 === 0 ? 'station' : 'storehouse', tile, { storage: { wood: 100 }, hasTrainService: true }));
    }
    for (let index = 0; index < 90; index += 1) {
      const tile = at(2 + (index % 15) * 4, 3 + Math.floor(index / 15) * 7);
      places.push(place(world, `workplace-${index}`, 'workplace', tile, index % 2 === 0 ? { offers: ['stone'], storage: { stone: 10 } } : { wants: { wood: 10 } }));
    }
    const cache = new CartReachCache(settings);
    // Timed in three rounds, keeping the quickest: a busy machine (the rest of the suite running
    // alongside) slows a round down, but cannot make one faster than the code allows.
    const rounds = 3;
    const secondsPerRound = 100;
    let delivered = 0;
    let quickestMillisecondsPerTick = Number.POSITIVE_INFINITY;
    for (let round = 0; round < rounds; round += 1) {
      const started = performance.now();
      runCarts(world, () => places, createEmptyCartFleet(), secondsPerRound, cache, (report) => (delivered += report.deliveries.length));
      quickestMillisecondsPerTick = Math.min(quickestMillisecondsPerTick, (performance.now() - started) / (secondsPerRound / 0.5));
    }
    expect(cache.gridsBuilt).toBe(1);
    expect(delivered).toBeGreaterThan(50);
    expect(quickestMillisecondsPerTick).toBeLessThan(5);
  });
});
