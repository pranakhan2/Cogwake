// Per-island totals over the last minute: produced, consumed, shipped in and out.

import { describe, expect, it } from 'vitest';
import type { HolderRole, MovementEnd } from '../../src/debug/movements/holdingsSnapshot';
import { totalsPerIslandSince } from '../../src/debug/movements/movementTotals';
import type { Movement, MovementKind } from '../../src/debug/movements/movementTypes';

function end(key: string, role: HolderRole, islandId: string | null): MovementEnd {
  return { key, role, label: key, islandId, buildingId: null, tile: null };
}

function movement(tick: number, kind: MovementKind, amount: number, from: MovementEnd | null, to: MovementEnd | null): Movement {
  return { tick, kind, resource: 'wood', amount, from, to };
}

const homeDepot = end('depot', 'storehouse', 'home');
const homeHarbour = end('harbourHome', 'storehouse', 'home');
const ship = end('route', 'ship', 'home');
const camp = end('camp', 'producer', 'home');

describe('totalsPerIslandSince', () => {
  it('adds up production, consumption and construction payments per island', () => {
    const totals = totalsPerIslandSince(
      [
        movement(10, 'produced', 1, null, camp),
        movement(20, 'produced', 1, null, camp),
        movement(30, 'collected', 2, camp, homeDepot),
        movement(40, 'paidForConstruction', 5, homeDepot, end('site', 'constructionSite', 'home')),
      ],
      0,
    );
    expect(totals).toEqual([
      { islandId: 'home', resource: 'wood', totals: { produced: 2, consumed: 5, shippedIn: 0, shippedOut: 0 }, isShippedBothWays: false },
    ]);
  });

  it('leaves out movements before the window', () => {
    const totals = totalsPerIslandSince([movement(5, 'produced', 1, null, camp), movement(15, 'produced', 1, null, camp)], 10);
    expect(totals[0]?.totals.produced).toBe(1);
  });

  it('flags a resource both shipped out of and into the same island, the sign of goods going round in a loop', () => {
    const totals = totalsPerIslandSince(
      [movement(10, 'loaded', 6, homeHarbour, ship), movement(400, 'unloaded', 6, { ...ship, islandId: 'home' }, homeHarbour)],
      0,
    );
    expect(totals[0]).toMatchObject({ totals: { shippedOut: 6, shippedIn: 6 }, isShippedBothWays: true });
  });

  it('does not count trains or carts as shipping', () => {
    const train = end('train>station', 'train', 'home');
    const platform = end('station', 'station', 'home');
    const cart = end('cart', 'cart', 'home');
    const totals = totalsPerIslandSince(
      [
        movement(10, 'loaded', 3, platform, train),
        movement(20, 'unloaded', 3, train, platform),
        movement(30, 'loadedOntoCart', 3, platform, cart),
        movement(40, 'unloadedFromCart', 3, cart, homeDepot),
      ],
      0,
    );
    expect(totals).toEqual([]);
  });
});
