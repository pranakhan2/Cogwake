// The movement log is read off the difference between two holdings
// snapshots; these tests build snapshots by hand for each situation.

import { describe, expect, it } from 'vitest';
import { skippedUntilInterfacePort } from '../helpers/skipReasons';
import type { ResourceAmounts } from '../../src/game-data';
import { describeMovementsBetween } from '../../src/debug/movements/describeMovementsBetween';
import type { HolderRole, HolderSnapshot, HoldingsSnapshot, ProductionFacts } from '../../src/debug/movements/holdingsSnapshot';

interface HolderOptions {
  readonly islandId?: string | null;
  readonly production?: ProductionFacts;
  readonly fedSecondsRemaining?: number;
}

function holder(key: string, role: HolderRole, amounts: ResourceAmounts, options: HolderOptions = {}): HolderSnapshot {
  return {
    key,
    role,
    label: key,
    islandId: options.islandId === undefined ? 'home' : options.islandId,
    buildingId: key,
    amounts,
    production: options.production ?? null,
    fedSecondsRemaining: options.fedSecondsRemaining ?? null,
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

describe.skip(skippedUntilInterfacePort('describeMovementsBetween'), () => {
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
    const train = holder('line>depotStation', 'train', { stone: 5 });
    const before = snapshot(1, train, holder('platform', 'station', { stone: 3 }), holder('depot', 'storehouse', {}));
    const after = snapshot(2, holder('platform', 'station', {}), holder('depot', 'storehouse', { stone: 8 }));
    expect(summary(before, after)).toEqual(['unloaded 5 stone line>depotStation > depot', 'transferred 3 stone platform > depot']);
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
