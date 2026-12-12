// A cart left holding goods its full home cannot take carries them on to a
// building that wants them or a storehouse with room, instead of sitting
// loaded, and so out of work, for good (docs/GAME_DESIGN.md section 8,
// "Roads, carts and walking").

import { describe, expect, it } from 'vitest';
import { CartReachCache } from '../../src/simulation/roads/cartReach';
import { createEmptyCartFleet } from '../../src/simulation/roads/cartState';
import { at, flatRows, place, roadWorld, runCarts, settings } from './roadTestGround';

describe('a cart stranded with goods at a full station', () => {
  it('takes them to a storehouse with room and goes back to work', () => {
    const world = roadWorld(flatRows(14, 9));
    const station = place(world, 'station', 'station', at(2, 4), { storage: { wood: 30 }, wants: { wood: 30 }, hasTrainService: true });
    const depot = place(world, 'depot', 'storehouse', at(6, 4));
    const fleet = createEmptyCartFleet();
    const cartId = 'station/cart-1';
    fleet.carts[cartId] = { id: cartId, homePlaceId: station.id, islandId: station.islandId, tile: station.tile, job: null, load: { resource: 'wood', amount: 5 }, leg: null };
    runCarts(world, () => [station, depot], fleet, 120, new CartReachCache(settings));
    expect(depot.storage.wood).toBe(5);
    expect(station.storage.wood).toBe(30);
    expect(fleet.carts[cartId]).toMatchObject({ load: null, job: null, leg: null, tile: station.tile });
  });
});
