// Carts never lose or make goods, never get stuck when the world changes
// under them, and keep working: long randomised runs with roads laid and
// removed, buildings built and demolished, and storehouses taken away.

import { describe, expect, it } from 'vitest';
import type { ResourceKind } from '../../src/game-data';
import type { CartPlace } from '../../src/simulation/roads/cartPlaces';
import { CartReachCache } from '../../src/simulation/roads/cartReach';
import { createEmptyCartFleet, goodsAboardCarts, type CartFleet, type CartLeg } from '../../src/simulation/roads/cartState';
import { layRoad } from '../../src/simulation/roads/layRoad';
import { removeRoad } from '../../src/simulation/roads/roadRemoval';
import { SeededRandom } from '../../src/simulation/world/SeededRandom';
import { at, demolish, path, place, road, roadWorld, runCarts, settings, type RoadWorld } from './roadTestGround';

/** A list of its own rather than the game's, so a good added to the game does not reshuffle these runs. */
const goodsInPlay: readonly ResourceKind[] = ['wood', 'stone', 'food', 'ironOre', 'iron', 'coal'];
/** Carts keep at work to the end: runs in which they stop fall far short of this. */
const fewestDeliveries = 200;

function totalGoods(places: readonly CartPlace[], fleet: CartFleet, resource: ResourceKind): number {
  return places.reduce((total, held) => total + (held.storage[resource] ?? 0), 0) + goodsAboardCarts(fleet, resource);
}

function randomRows(random: SeededRandom): string[] {
  return Array.from({ length: 16 }, (_unused, row) =>
    Array.from({ length: 26 }, (_alsoUnused, column) => {
      if (column === 13 && row > 2 && row < 13) return '~';
      return String(Math.round((Math.sin(column / 4 + row / 5) + 1) * 0.6 + random.nextBetween(-0.2, 0.2)));
    }).join(''),
  );
}

function freeTile(world: RoadWorld, random: SeededRandom): { column: number; row: number } {
  for (;;) {
    const tile = at(random.nextIntegerBelow(26), random.nextIntegerBelow(16));
    const mapTile = world.ground.map.tiles[tile.row * 26 + tile.column];
    if (mapTile !== undefined && mapTile.terrain !== 'ocean' && mapTile.buildingId === null && world.roads.tilesByKey[`${tile.column},${tile.row}`] === undefined) {
      return tile;
    }
  }
}

function randomWorkplace(world: RoadWorld, random: SeededRandom, id: string, startsEmpty = false): CartPlace {
  const offers = random.nextBetween(0, 1) < 0.6 ? [random.pickFrom(goodsInPlay)] : [];
  const wanted = random.pickFrom(goodsInPlay);
  return place(world, id, 'workplace', freeTile(world, random), {
    offers,
    wants: offers.includes(wanted) ? {} : { [wanted]: 5 + random.nextIntegerBelow(6) },
    storage: startsEmpty ? {} : Object.fromEntries(offers.map((resource) => [resource, random.nextIntegerBelow(11)])),
  });
}

describe('carts never lose or make goods, and never get stuck', () => {
  it.each([3, 17, 29, 41, 53, 67])('over a long run with roads, buildings and storehouses changing (seed %i)', (seed) => {
    const random = new SeededRandom(seed);
    const world = roadWorld(randomRows(random));
    const places: CartPlace[] = [
      place(world, 'depot', 'storehouse', freeTile(world, random), { storage: { wood: 60, stone: 60, food: 60, ironOre: 30 } }),
      place(world, 'harbour', 'storehouse', freeTile(world, random), { wants: { food: 20 } }),
      place(world, 'station', 'station', freeTile(world, random), { hasTrainService: true, wants: { wood: 10 }, storage: { iron: 12 } }),
      ...Array.from({ length: 8 }, (_unused, index) => randomWorkplace(world, random, `workplace-${index}`)),
    ];
    const fleet = createEmptyCartFleet();
    const cache = new CartReachCache(settings);
    const goneWithBuildings = new Map<ResourceKind, number>();
    const madeLessUsed = new Map<ResourceKind, number>();
    const startTotals = new Map(goodsInPlay.map((resource) => [resource, totalGoods(places, fleet, resource)]));
    const legStartedAt = new Map<string, { leg: CartLeg; tick: number }>();
    let deliveries = 0;
    let nextId = 100;
    runCarts(world, () => places, fleet, 3000, cache, (report, tick) => {
      deliveries += report.deliveries.length;
      for (const load of report.strandedLoads) {
        goneWithBuildings.set(load.resource, (goneWithBuildings.get(load.resource) ?? 0) + load.amount);
      }
      for (const resource of goodsInPlay) {
        expect(totalGoods(places, fleet, resource) + (goneWithBuildings.get(resource) ?? 0) - (madeLessUsed.get(resource) ?? 0)).toBe(startTotals.get(resource));
      }
      for (const held of places) {
        for (const resource of goodsInPlay) {
          expect(held.storage[resource] ?? 0).toBeGreaterThanOrEqual(0);
          expect(held.storage[resource] ?? 0).toBeLessThanOrEqual(held.capacityPerResource);
        }
      }
      for (const cart of Object.values(fleet.carts)) {
        const known = legStartedAt.get(cart.id);
        if (cart.leg === null) {
          legStartedAt.delete(cart.id);
        } else if (known === undefined || known.leg !== cart.leg) {
          legStartedAt.set(cart.id, { leg: cart.leg, tick });
        }
        expect((tick - (legStartedAt.get(cart.id)?.tick ?? tick)) * 0.5).toBeLessThan(longestLegSeconds);
      }
      if (tick % productionEveryTicks === 0) {
        produceAndConsume(places, madeLessUsed);
      }
      if (tick % 40 === 0) {
        changeSomething(world, places, random, goneWithBuildings, () => `building-${(nextId += 1)}`);
      }
    });
    expect(deliveries).toBeGreaterThan(fewestDeliveries);
  });
});

const productionEveryTicks = 10;
/** No single leg of a cart's trip may take longer than this: a cart that does is stuck. */
const longestLegSeconds = 200;

/** Each producer makes one unit of what it offers, and each consumer uses one unit of what it wants, if it can. */
function produceAndConsume(places: readonly CartPlace[], madeLessUsed: Map<ResourceKind, number>): void {
  for (const held of places.filter((candidate) => candidate.role === 'workplace')) {
    for (const resource of held.offers) {
      if ((held.storage[resource] ?? 0) < held.capacityPerResource) {
        held.storage[resource] = (held.storage[resource] ?? 0) + 1;
        madeLessUsed.set(resource, (madeLessUsed.get(resource) ?? 0) + 1);
      }
    }
    for (const resource of goodsInPlay.filter((candidate) => (held.wants[candidate] ?? 0) > 0)) {
      if ((held.storage[resource] ?? 0) > 0) {
        held.storage[resource] = (held.storage[resource] ?? 0) - 1;
        madeLessUsed.set(resource, (madeLessUsed.get(resource) ?? 0) - 1);
      }
    }
  }
}

function changeSomething(world: RoadWorld, places: CartPlace[], random: SeededRandom, gone: Map<ResourceKind, number>, newId: () => string): void {
  if (!places.some((held) => held.role === 'storehouse')) {
    // As a player would: without one there are no carts, and nothing left to check.
    places.push(place(world, newId(), 'storehouse', freeTile(world, random)));
    return;
  }
  const choice = random.nextIntegerBelow(6);
  if (choice <= 1) {
    const from = freeTile(world, random);
    const to = random.nextBetween(0, 1) < 0.5 ? at(from.column + random.nextIntegerBelow(9) - 4, from.row) : at(from.column, from.row + random.nextIntegerBelow(9) - 4);
    layRoad(world.ground, world.roads, path([from.column, from.row], [to.column, to.row]), settings);
  } else if (choice === 2) {
    const roads = Object.values(world.roads.tilesByKey);
    const victim = roads.length === 0 ? null : random.pickFrom(roads);
    if (victim !== null) {
      removeRoad(world.roads, world.railways, [victim.tile], settings);
    }
  } else if (choice === 3 && places.length > 4) {
    const victim = random.pickFrom(places);
    places.splice(places.indexOf(victim), 1);
    demolish(world, victim);
    for (const resource of goodsInPlay) {
      gone.set(resource, (gone.get(resource) ?? 0) + (victim.storage[resource] ?? 0));
    }
  } else {
    places.push(randomWorkplace(world, random, newId(), true));
  }
}

describe('changes under a moving cart', () => {
  function crossingWorld() {
    const world = roadWorld(['00000~00000', '00000~00000', '00000~00000']);
    const depot = place(world, 'depot', 'storehouse', at(1, 1));
    const camp = place(world, 'camp', 'workplace', at(8, 1), { offers: ['wood'], storage: { wood: 10 } });
    road(world, path([2, 1], [7, 1]));
    return { world, depot, camp };
  }

  it('a cart beyond a bridge that is taken away is set back down at home, with its load', () => {
    const { world, depot, camp } = crossingWorld();
    const fleet = createEmptyCartFleet();
    const cache = new CartReachCache(settings);
    const setDown: string[] = [];
    runCarts(world, () => [depot, camp], fleet, 7, cache);
    expect(Object.values(fleet.carts).some((cart) => cart.load !== null && cart.tile.column > 5)).toBe(true);
    removeRoad(world.roads, world.railways, [at(5, 1)], settings);
    runCarts(world, () => [depot, camp], fleet, 30, cache, (report) => setDown.push(...report.cartsSetDownAtHome));
    expect(setDown.length).toBeGreaterThan(0);
    expect((depot.storage.wood ?? 0) + (camp.storage.wood ?? 0) + goodsAboardCarts(fleet, 'wood')).toBe(10);
    expect(Object.values(fleet.carts).every((cart) => cart.leg === null && cart.tile.column === 1)).toBe(true);
  });

  it('a cart whose road is removed carries on over open ground, and one whose way is built over goes round', () => {
    const world = roadWorld(['0000000000', '0000000000', '0000000000']);
    const depot = place(world, 'depot', 'storehouse', at(1, 1));
    const camp = place(world, 'camp', 'workplace', at(8, 1), { offers: ['wood'], storage: { wood: 5 } });
    road(world, path([2, 1], [7, 1]));
    const fleet = createEmptyCartFleet();
    const cache = new CartReachCache(settings);
    const places = [depot, camp];
    runCarts(world, () => places, fleet, 2, cache);
    removeRoad(world.roads, world.railways, path([2, 1], [7, 1]), settings);
    places.push(place(world, 'shed', 'other', at(5, 1)));
    runCarts(world, () => places, fleet, 60, cache);
    expect(depot.storage.wood).toBe(5);
  });

  it('carts of a demolished storehouse leave, handing back what they carried', () => {
    const { world, depot, camp } = crossingWorld();
    const fleet = createEmptyCartFleet();
    const cache = new CartReachCache(settings);
    runCarts(world, () => [depot, camp], fleet, 7, cache);
    demolish(world, depot);
    let handedBack = 0;
    runCarts(world, () => [camp], fleet, 5, cache, (report) => (handedBack += report.strandedLoads.reduce((total, load) => total + load.amount, 0)));
    expect(Object.keys(fleet.carts)).toHaveLength(0);
    expect(handedBack + (camp.storage.wood ?? 0)).toBe(10);
  });
});
