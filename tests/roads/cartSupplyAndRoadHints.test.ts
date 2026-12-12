// Carts bring a place the good it is shortest of first, so a harbour wanting
// stone and wood is not sent stone after stone while it has no wood. "Would
// a road help?" points to a hub that would really serve the building (a
// storehouse, or a station a train calls at), and may cross track square-on
// at a level crossing (docs/GAME_DESIGN.md section 8, "Roads, carts and walking").

import { describe, expect, it } from 'vitest';
import { jobOfferFor } from '../../src/simulation/roads/cartJobs';
import { createEmptyCartFleet } from '../../src/simulation/roads/cartState';
import { planRoad } from '../../src/simulation/roads/roadPlanning';
import { suggestRoad } from '../../src/simulation/roads/roadSuggestion';
import { lay } from '../railway/railwayTestGround';
import { at, flatRows, path, place, roadWorld, settings, viewOf } from './roadTestGround';

describe('carts supply the good a place is shortest of first', () => {
  it('sends wood to a harbour that has stone but no wood, though stone sorts first', () => {
    const world = roadWorld(flatRows(20, 9));
    const depot = place(world, 'depot', 'storehouse', at(2, 4), { storage: { stone: 100, wood: 100 } });
    const harbour = place(world, 'harbour', 'storehouse', at(6, 4), { storage: { stone: 35 }, wants: { stone: 60, wood: 60 } });
    const offer = jobOfferFor(viewOf(world, [depot, harbour]), createEmptyCartFleet(), harbour);
    expect(offer?.job).toMatchObject({ kind: 'supply', resource: 'wood', pickupPlaceId: 'depot' });
  });
});

describe('a suggested road', () => {
  it('leads to a storehouse rather than to a nearer station no train calls at', () => {
    const world = roadWorld(flatRows(40, 9));
    const depot = place(world, 'depot', 'storehouse', at(2, 4));
    const idleStation = place(world, 'station', 'station', at(26, 4), { hasTrainService: false });
    const far = place(world, 'quarry', 'workplace', at(16, 4), { offers: ['stone'] });
    expect(suggestRoad(viewOf(world, [depot, idleStation, far]), world.ground, far, settings)).toMatchObject({ hubId: 'depot', bringsIntoRange: true });
  });

  it('crosses a railway line square-on where that is the way to the storehouse, and planRoad accepts it', () => {
    const world = roadWorld(flatRows(9, 30));
    lay({ map: world.ground.map, heights: world.ground.heights }, world.railways, path([0, 10], [8, 10]));
    const depot = place(world, 'depot', 'storehouse', at(4, 2));
    const far = place(world, 'quarry', 'workplace', at(4, 18), { offers: ['stone'] });
    const suggestion = suggestRoad(viewOf(world, [depot, far]), world.ground, far, settings);
    expect(suggestion?.bringsIntoRange).toBe(true);
    expect(suggestion?.routeTiles).toContainEqual(at(4, 10));
    expect(planRoad(world.ground, world.roads, suggestion?.routeTiles ?? [], settings).isBuildable).toBe(true);
  });
});
