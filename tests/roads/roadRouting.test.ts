// The game works out the route of a drawn road: it goes round buildings,
// crosses track as a level crossing, bridges narrow water, follows existing
// road, ends at a building's door, and offers the buildable part when it
// cannot go all the way (docs/GAME_DESIGN.md section 8, "Drawing track and roads").

import { describe, expect, it } from 'vitest';
import { layRoad } from '../../src/simulation/roads/layRoad';
import { routeRoad } from '../../src/simulation/roads/roadRouting';
import { roadStretchBetween } from '../../src/simulation/roads/roadStretch';
import { hasRoad } from '../../src/simulation/roads/roadState';
import { lay } from '../railway/railwayTestGround';
import { at, flatRows, path, place, road, roadWorld, settings, type RoadWorld } from './roadTestGround';

function expectLayable(world: RoadWorld, routeTiles: readonly { column: number; row: number }[]): void {
  const roads = structuredClone(world.roads);
  const railways = structuredClone(world.railways);
  expect(layRoad({ ...world.ground, railways }, roads, routeTiles, settings).laid).toBe(true);
}

describe('routing a drawn road', () => {
  it('goes round a building in the way', () => {
    const world = roadWorld(['00000000', '00000000', '000B0000', '00000000']);
    const route = routeRoad(world.ground, world.roads, { from: at(0, 2), to: at(7, 2) }, settings);
    expect(route.reachesTarget).toBe(true);
    expect(route.plan.routeTiles).not.toContainEqual(at(3, 2));
    expectLayable(world, route.plan.routeTiles);
  });

  it('ends at the door of a building it is drawn to', () => {
    const world = roadWorld(flatRows(10, 5));
    place(world, 'mill', 'workplace', at(8, 2));
    const route = routeRoad(world.ground, world.roads, { from: at(1, 2), to: at(8, 2) }, settings);
    expect(route.reachesTarget).toBe(true);
    expect(route.plan.routeTiles[route.plan.routeTiles.length - 1]).toEqual(at(7, 2));
    expectLayable(world, route.plan.routeTiles);
  });

  it('crosses track square-on as a level crossing', () => {
    const world = roadWorld(flatRows(12, 7));
    lay({ map: world.ground.map, heights: world.ground.heights }, world.railways, path([1, 3], [10, 3]));
    const route = routeRoad(world.ground, world.roads, { from: at(4, 0), to: at(6, 6) }, settings);
    expect(route.reachesTarget).toBe(true);
    expect(route.plan.levelCrossings).toHaveLength(1);
    expectLayable(world, route.plan.routeTiles);
  });

  it('bridges a narrow river', () => {
    const world = roadWorld(['000~0000', '000~0000', '000~0000']);
    const route = routeRoad(world.ground, world.roads, { from: at(0, 1), to: at(7, 1) }, settings);
    expect(route.reachesTarget).toBe(true);
    expect(route.plan.bridges).toHaveLength(1);
    expectLayable(world, route.plan.routeTiles);
  });

  it('runs over an existing road bridge', () => {
    const world = roadWorld(['0000~~0000', '0000~~0000', '0000~~0000']);
    road(world, path([2, 1], [7, 1]));
    const route = routeRoad(world.ground, world.roads, { from: at(0, 1), to: at(9, 1) }, settings);
    expect(route.reachesTarget).toBe(true);
    expect(route.plan.newTiles.map((tile) => tile.tile)).toEqual([at(0, 1), at(1, 1), at(8, 1), at(9, 1)]);
    expectLayable(world, route.plan.routeTiles);
  });

  it('names the water as the true cause, and where it starts', () => {
    const world = roadWorld(['00B00~~~~~00', '00000~~~~~00']);
    const route = routeRoad(world.ground, world.roads, { from: at(0, 0), to: at(11, 0) }, settings);
    expect(route.stop?.reason).toBe('waterTooWide');
    expect(route.stop?.causeTile?.column).toBe(5);
  });

  it('follows existing road rather than laying beside it', () => {
    const world = roadWorld(flatRows(12, 5));
    road(world, path([2, 2], [9, 2]));
    const route = routeRoad(world.ground, world.roads, { from: at(1, 2), to: at(10, 2) }, settings);
    expect(route.plan.newTiles.map((tile) => tile.tile)).toEqual([at(1, 2), at(10, 2)]);
  });

  it('stops at a wide river and says why', () => {
    const world = roadWorld(['00~~~~00', '00~~~~00']);
    const route = routeRoad(world.ground, world.roads, { from: at(0, 0), to: at(7, 0) }, settings);
    expect(route.reachesTarget).toBe(false);
    expect(route.stop?.reason).toBe('waterTooWide');
    expect(route.plan.isBuildable).toBe(true);
  });

  it('offers the part the island can afford', () => {
    const world = roadWorld(flatRows(12, 3));
    const route = routeRoad(world.ground, world.roads, { from: at(0, 1), to: at(10, 1) }, settings, { availableResources: { stone: 4 } });
    expect(route.plan.isBuildable).toBe(true);
    expect(route.plan.newTiles).toHaveLength(4);
    expect(route.stop?.reason).toBe('cannotAffordMore');
  });

  it('is steered by the finger and the same every time', () => {
    const world = roadWorld(['0000000000', '0000000000', '0000BB0000', '0000000000', '0000000000']);
    const above = routeRoad(world.ground, world.roads, { from: at(1, 2), to: at(8, 2), through: [at(5, 0)] }, settings);
    const below = routeRoad(world.ground, world.roads, { from: at(1, 2), to: at(8, 2), through: [at(5, 4)] }, settings);
    expect(above.plan.routeTiles.some((tile) => tile.row < 2)).toBe(true);
    expect(below.plan.routeTiles.some((tile) => tile.row > 2)).toBe(true);
    expect(routeRoad(world.ground, world.roads, { from: at(1, 2), to: at(8, 2), through: [at(5, 4)] }, settings)).toEqual(below);
  });
});

describe('dragging to erase road', () => {
  it('takes up the road between two marked tiles, with the refund', () => {
    const world = roadWorld(flatRows(10, 6));
    road(world, path([1, 1], [8, 1], [8, 4]));
    const stretch = roadStretchBetween(world.roads, at(3, 1), at(8, 3), settings);
    expect(stretch.tilesToRemove).toHaveLength(8);
    expect(hasRoad(world.roads, at(3, 1))).toBe(true);
    expect(Object.values(stretch.refund).some((quantity) => quantity > 0)).toBe(true);
  });
});
