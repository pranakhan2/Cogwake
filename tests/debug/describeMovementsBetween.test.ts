// The movement log is read off the difference between two holdings
// snapshots; these tests build snapshots by hand for each situation.

import { describe, expect, it } from 'vitest';
import type { ResourceAmounts } from '../../src/game-data';
import { describeMovementsBetween } from '../../src/debug/movements/describeMovementsBetween';
import type { HolderRole, HolderSnapshot, HoldingsSnapshot, ProductionFacts } from '../../src/debug/movements/holdingsSnapshot';

interface HolderOptions {
  readonly islandId?: string | null;
  readonly production?: ProductionFacts;
  readonly fedSecondsRemaining?: number;
  readonly partnerKeys?: readonly string[];
  readonly purchase?: string;
}

function holder(key: string, role: HolderRole, amounts: ResourceAmounts, options: HolderOptions = {}): HolderSnapshot {
  return {
    key,
    role,
    label: key,
    islandId: options.islandId === undefined ? 'home' : options.islandId,
    buildingId: key,
    tile: null,
    amounts,
    production: options.production ?? null,
    fedSecondsRemaining: options.fedSecondsRemaining ?? null,
    partnerKeys: options.partnerKeys ?? [],
    purchase: options.purchase ?? (role === 'constructionSite' || role === 'works' ? role : null),
  };
}

function snapshot(tick: number, ...holders: HolderSnapshot[]): HoldingsSnapshot {
  return { tick, holders: new Map(holders.map((entry) => [entry.key, entry])) };
}

const quarryRecipe = { inputs: {}, outputs: { stone: 1 }, cycleSeconds: 10 };
const smelterRecipe = { inputs: { ironOre: 2, wood: 1 }, outputs: { iron: 1 }, cycleSeconds: 20 };

function summary(before: HoldingsSnapshot, after: HoldingsSnapshot): string[] {
  return describeMovementsBetween(before, after).map(
    (movement) => `${movement.kind} ${movement.amount} ${movement.resource} ${movement.from?.key ?? '-'} > ${movement.to?.key ?? '-'}`,
  );
}

describe('describeMovementsBetween', () => {
  it('reports nothing when nothing changed', () => {
    const depot = holder('depot', 'storehouse', { wood: 5 });
    expect(summary(snapshot(1, depot), snapshot(2, depot))).toEqual([]);
  });

  it('pairs a single decrease with a single increase as one movement from source to destination', () => {
    const before = snapshot(1, holder('camp', 'producer', { wood: 2 }), holder('depot', 'storehouse', { wood: 10 }));
    const after = snapshot(2, holder('camp', 'producer', {}), holder('depot', 'storehouse', { wood: 12 }));
    expect(summary(before, after)).toEqual(['collected 2 wood camp > depot']);
  });

  it('reports a finished cycle as produced, even when the output was collected in the same tick', () => {
    const production = (completedCycles: number): ProductionFacts => ({ completedCycles, inputsTakenForCurrentCycle: false, recipe: quarryRecipe });
    const before = snapshot(1, holder('quarry', 'producer', {}, { production: production(4) }), holder('depot', 'storehouse', {}));
    const after = snapshot(2, holder('quarry', 'producer', {}, { production: production(5) }), holder('depot', 'storehouse', { stone: 1 }));
    expect(summary(before, after)).toEqual(['produced 1 stone - > quarry', 'collected 1 stone quarry > depot']);
  });

  it('reports a started cycle as consuming the recipe inputs', () => {
    const production = (taken: boolean): ProductionFacts => ({ completedCycles: 0, inputsTakenForCurrentCycle: taken, recipe: smelterRecipe });
    const before = snapshot(1, holder('smelter', 'producer', { ironOre: 4, wood: 2 }, { production: production(false) }));
    const after = snapshot(2, holder('smelter', 'producer', { ironOre: 2, wood: 1 }, { production: production(true) }));
    expect(summary(before, after)).toEqual(['consumed 2 ironOre smelter > -', 'consumed 1 wood smelter > -']);
  });

  it('reports a cottage whose fed time jumped up as eating one unit of food', () => {
    const before = snapshot(1, holder('cottage', 'cottage', { food: 3 }, { fedSecondsRemaining: 0.05 }));
    const after = snapshot(2, holder('cottage', 'cottage', { food: 2 }, { fedSecondsRemaining: 30 }));
    expect(summary(before, after)).toEqual(['eaten 1 food cottage > -']);
  });

  it('splits one source between several destinations', () => {
    const before = snapshot(1, holder('depot', 'storehouse', { food: 10 }), holder('cottageA', 'cottage', {}), holder('cottageB', 'cottage', {}));
    const after = snapshot(2, holder('depot', 'storehouse', { food: 4 }), holder('cottageA', 'cottage', { food: 4 }), holder('cottageB', 'cottage', { food: 2 }));
    expect(summary(before, after)).toEqual(['supplied 4 food depot > cottageA', 'supplied 2 food depot > cottageB']);
  });

  it('gathers several sources into one destination', () => {
    const cartA = holder('cartA', 'cart', { stone: 5 });
    const before = snapshot(1, cartA, holder('platform', 'station', { stone: 3 }), holder('depot', 'storehouse', {}));
    const after = snapshot(2, holder('cartA', 'cart', {}), holder('platform', 'station', {}), holder('depot', 'storehouse', { stone: 8 }));
    expect(summary(before, after)).toEqual(['unloadedFromCart 5 stone cartA > depot', 'transferred 3 stone platform > depot']);
  });

  it('pairs equal amounts one to one before falling back to "moved" for the ambiguous rest', () => {
    const before = snapshot(1, holder('a', 'storehouse', { wood: 7 }), holder('b', 'storehouse', { wood: 3 }), holder('c', 'storehouse', { wood: 2 }), holder('d', 'storehouse', {}), holder('e', 'storehouse', {}), holder('f', 'storehouse', {}));
    const after = snapshot(2, holder('a', 'storehouse', {}), holder('b', 'storehouse', { wood: 1 }), holder('c', 'storehouse', {}), holder('d', 'storehouse', { wood: 7 }), holder('e', 'storehouse', { wood: 1 }), holder('f', 'storehouse', { wood: 3 }));
    expect(summary(before, after)).toEqual([
      'transferred 7 wood a > d',
      'moved 2 wood b > -',
      'moved 2 wood c > -',
      'moved 1 wood - > e',
      'moved 3 wood - > f',
    ]);
  });

  it('never pairs goods across islands', () => {
    const before = snapshot(1, holder('homeDepot', 'storehouse', { wood: 5 }), holder('ironDepot', 'storehouse', {}, { islandId: 'iron' }));
    const after = snapshot(2, holder('homeDepot', 'storehouse', {}), holder('ironDepot', 'storehouse', { wood: 5 }, { islandId: 'iron' }));
    expect(summary(before, after)).toEqual(['lost 5 wood homeDepot > -', 'appeared 5 wood - > ironDepot']);
  });

  it('places a ship at the harbour it is docked at, so its unloading pairs with that harbour', () => {
    const atSea = holder('route', 'ship', { ironOre: 6 }, { islandId: null });
    const docked = holder('route', 'ship', {}, { islandId: 'home' });
    const before = snapshot(1, atSea, holder('harbour', 'storehouse', {}));
    const after = snapshot(2, docked, holder('harbour', 'storehouse', { ironOre: 6 }));
    expect(summary(before, after)).toEqual(['unloaded 6 ironOre route > harbour']);
  });

  it('names a storehouse decrease while a new construction site appeared as its payment', () => {
    const before = snapshot(1, holder('depot', 'storehouse', { wood: 20, stone: 10 }));
    const after = snapshot(2, holder('depot', 'storehouse', { wood: 12, stone: 10 }), holder('site', 'constructionSite', {}));
    expect(summary(before, after)).toEqual(['paidForConstruction 8 wood depot > site']);
  });

  it('names a storehouse increase while a building disappeared as its refund', () => {
    const before = snapshot(1, holder('depot', 'storehouse', { wood: 0 }), holder('camp', 'producer', {}));
    const after = snapshot(2, holder('depot', 'storehouse', { wood: 4 }));
    expect(summary(before, after)).toEqual(['refunded 4 wood camp > depot']);
  });

  it('marks unpaired changes made by a debug tool as added or removed by debug', () => {
    const before = snapshot(1, holder('depot', 'storehouse', { wood: 1, stone: 5 }));
    const after = snapshot(1, holder('depot', 'storehouse', { wood: 51, stone: 0 }));
    expect(describeMovementsBetween(before, after, 'debugTool').map((movement) => `${movement.kind} ${movement.resource}`)).toEqual([
      'removedByDebug stone',
      'addedByDebug wood',
    ]);
  });
});

describe('describeMovementsBetween with railways, roads and carts', () => {
  it('names goods a cart fetches from a producer as collected, and their drop at a storehouse as unloaded from the cart', () => {
    const job = { partnerKeys: ['depot', 'camp'] };
    const fetching = summary(
      snapshot(1, holder('camp', 'producer', { wood: 5 }), holder('cart', 'cart', {}, job)),
      snapshot(2, holder('camp', 'producer', {}), holder('cart', 'cart', { wood: 5 }, job)),
    );
    const dropping = summary(
      snapshot(3, holder('cart', 'cart', { wood: 5 }, job), holder('depot', 'storehouse', {})),
      snapshot(4, holder('cart', 'cart', {}), holder('depot', 'storehouse', { wood: 5 })),
    );
    expect([...fetching, ...dropping]).toEqual(['collected 5 wood camp > cart', 'unloadedFromCart 5 wood cart > depot']);
  });

  it('names goods a cart takes from a hub as loaded onto the cart, and their drop at a producer as supplied', () => {
    const taking = summary(
      snapshot(1, holder('depot', 'storehouse', { ironOre: 5 }), holder('cart', 'cart', {})),
      snapshot(2, holder('depot', 'storehouse', {}), holder('cart', 'cart', { ironOre: 5 })),
    );
    const supplying = summary(
      snapshot(3, holder('cart', 'cart', { ironOre: 5 }), holder('smelter', 'producer', {})),
      snapshot(4, holder('cart', 'cart', {}), holder('smelter', 'producer', { ironOre: 5 })),
    );
    expect([...taking, ...supplying]).toEqual(['loadedOntoCart 5 ironOre depot > cart', 'supplied 5 ironOre cart > smelter']);
  });

  it('names goods going from a platform into a train car as loaded, and off it onto a platform as unloaded', () => {
    const loading = summary(
      snapshot(1, holder('stationA', 'station', { stone: 10 })),
      snapshot(2, holder('stationA', 'station', {}), holder('train>stationB', 'train', { stone: 10 }, { partnerKeys: ['stationA'] })),
    );
    const unloading = summary(
      snapshot(3, holder('train>stationB', 'train', { stone: 10 }), holder('stationB', 'station', {})),
      snapshot(4, holder('stationB', 'station', { stone: 10 })),
    );
    expect([...loading, ...unloading]).toEqual(['loaded 10 stone stationA > train>stationB', 'unloaded 10 stone train>stationB > stationB']);
  });

  it('pairs each cart with the places its job names, even when several carts move the same amount in one tick', () => {
    const before = snapshot(
      1,
      holder('campA', 'producer', { wood: 5 }),
      holder('campB', 'producer', { wood: 5 }),
      holder('cartA', 'cart', {}, { partnerKeys: ['depot', 'campA'] }),
      holder('cartB', 'cart', {}, { partnerKeys: ['depot', 'campB'] }),
    );
    const after = snapshot(
      2,
      holder('campA', 'producer', {}),
      holder('campB', 'producer', {}),
      holder('cartA', 'cart', { wood: 5 }, { partnerKeys: ['depot', 'campA'] }),
      holder('cartB', 'cart', { wood: 5 }, { partnerKeys: ['depot', 'campB'] }),
    );
    expect(summary(before, after)).toEqual(['collected 5 wood campA > cartA', 'collected 5 wood campB > cartB']);
  });

  it('pairs a cart by the job it had before the drop, when the job is over afterwards', () => {
    const before = snapshot(1, holder('cart', 'cart', { stone: 5 }, { partnerKeys: ['depot', 'quarry', 'harbour'] }), holder('depot', 'storehouse', {}), holder('harbour', 'storehouse', {}));
    const after = snapshot(2, holder('cart', 'cart', {}, { partnerKeys: ['depot'] }), holder('depot', 'storehouse', { stone: 2 }), holder('harbour', 'storehouse', { stone: 3 }));
    expect(summary(before, after)).toEqual(['unloadedFromCart 2 stone cart > depot', 'unloadedFromCart 3 stone cart > harbour']);
  });

  it('names a storehouse decrease while new works appeared as the payment for the works', () => {
    const before = snapshot(1, holder('depot', 'storehouse', { wood: 20, stone: 10 }));
    const after = snapshot(2, holder('depot', 'storehouse', { wood: 14, stone: 7 }), holder('trackWorks', 'works', {}));
    expect(summary(before, after)).toEqual(['paidForConstruction 6 wood depot > trackWorks', 'paidForConstruction 3 stone depot > trackWorks']);
  });

  it('names a storehouse decrease while a train gained wagons as their payment', () => {
    const before = snapshot(1, holder('depot', 'storehouse', { wood: 30 }), holder('train', 'train', {}, { purchase: 'locomotive+goodsWagon' }));
    const after = snapshot(2, holder('depot', 'storehouse', { wood: 22 }), holder('train', 'train', {}, { purchase: 'locomotive+goodsWagon+goodsWagon' }));
    expect(summary(before, after)).toEqual(['paidForConstruction 8 wood depot > train']);
  });

  it('names the payment without naming what it paid for when several new things appeared at once', () => {
    const before = snapshot(1, holder('depot', 'storehouse', { wood: 50 }));
    const after = snapshot(2, holder('depot', 'storehouse', { wood: 20 }), holder('stationWorks', 'works', {}), holder('trackWorks', 'works', {}));
    expect(summary(before, after)).toEqual(['paidForConstruction 30 wood depot > -']);
  });

  it('logs goods that seem to pass from one cart to another as put down at their shared hub and taken up again', () => {
    const before = snapshot(
      1,
      holder('depotCart', 'cart', { stone: 5 }, { partnerKeys: ['depot', 'quarry', 'station'] }),
      holder('stationCart', 'cart', {}, { partnerKeys: ['station', 'harbour'] }),
      holder('station', 'station', { stone: 0 }),
    );
    const after = snapshot(
      2,
      holder('depotCart', 'cart', {}, { partnerKeys: ['depot'] }),
      holder('stationCart', 'cart', { stone: 5 }, { partnerKeys: ['station', 'harbour'] }),
      holder('station', 'station', { stone: 0 }),
    );
    expect(summary(before, after)).toEqual(['unloadedFromCart 5 stone depotCart > station', 'loadedOntoCart 5 stone station > stationCart']);
  });

  it("moves a removed station's platform goods into storage as a transfer", () => {
    const before = snapshot(1, holder('station', 'station', { food: 8 }), holder('depot', 'storehouse', {}));
    const after = snapshot(2, holder('depot', 'storehouse', { food: 8 }));
    expect(summary(before, after)).toEqual(['transferred 8 food station > depot']);
  });

  it('does not take a cart or train holder that disappeared for something removed that explains a refund', () => {
    const before = snapshot(1, holder('train>stationB', 'train', {}), holder('depot', 'storehouse', {}));
    const after = snapshot(2, holder('depot', 'storehouse', { wood: 3 }));
    expect(summary(before, after)).toEqual(['appeared 3 wood - > depot']);
  });
});
