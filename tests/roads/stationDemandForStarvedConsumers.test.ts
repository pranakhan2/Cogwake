// A station asks trains for a good that a consumer in its carts' reach
// wants, unless a storehouse that serves the consumer has the good to spare.
// A smelter beside a harbour that holds no wood is not looked after by that
// harbour, so the station must have wood brought (docs/GAME_DESIGN.md
// section 8, "Automatic cargo").

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { consumerTargetAt } from '../../src/simulation/travel/stationDemand';
import { createSmallWorld } from '../helpers/smallWorld';
import { at, flatRows, place, roadWorld, viewOf } from './roadTestGround';

describe('what a station wants trains to bring', () => {
  it('counts a consumer whose storehouse has none of the good, and not one whose storehouse has plenty', () => {
    const world = roadWorld(flatRows(16, 9));
    const station = place(world, 'station', 'station', at(2, 4), { hasTrainService: true });
    const harbour = place(world, 'harbour', 'storehouse', at(8, 4), { wants: { food: 60 } });
    const smelter = place(world, 'smelter', 'workplace', at(6, 6), { wants: { wood: 10, ironOre: 10 }, offers: ['iron'] });
    const target = () => consumerTargetAt(createSmallWorld(), gameData, viewOf(world, [station, harbour, smelter]), station, 'wood');
    expect(target()).toBe(10);
    harbour.storage.wood = 40;
    expect(target()).toBe(0);
  });
});
