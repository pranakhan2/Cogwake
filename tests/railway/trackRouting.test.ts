// The game works out the route of drawn track: the player gives where from
// and where to (and steers with the finger), and the route goes round
// buildings, bridges water, crosses roads square-on, joins the railway where
// it can, and offers the buildable part when it cannot go all the way
// (docs/GAME_DESIGN.md section 8, "Drawing track and roads").

import { describe, expect, it } from 'vitest';
import type { TileCoordinate } from '../../src/simulation/GameState';
import { layTrack } from '../../src/simulation/railway/layTrack';
import type { Railway } from '../../src/simulation/railway/railwayState';
import type { TrackGround } from '../../src/simulation/railway/trackGround';
import { trackPiecesOf } from '../../src/simulation/railway/trackPieces';
import { routeTrack } from '../../src/simulation/railway/trackRouting';
import { at, flatGround, groundFromRows, idIssuer, lay, path, settings } from './railwayTestGround';

function bendsIn(route: readonly TileCoordinate[]): number {
  let bends = 0;
  for (let index = 2; index < route.length; index += 1) {
    const [a, b, c] = [route[index - 2], route[index - 1], route[index]];
    if (a !== undefined && b !== undefined && c !== undefined && a.column !== c.column && a.row !== c.row) {
      bends += 1;
    }
  }
  return bends;
}

function expectLayable(ground: TrackGround, railways: Record<string, Railway>, route: readonly TileCoordinate[]): void {
  const copy = structuredClone(railways);
  expect(layTrack(ground, copy, route, settings, idIssuer()).laid).toBe(true);
}

describe('routing the first track on an island', () => {
  it('goes round a building in the way', () => {
    const ground = groundFromRows(['0000000000', '0000000000', '0000B00000', '0000000000', '0000000000']);
    const route = routeTrack(ground, {}, { from: at(1, 2), to: at(8, 2) }, settings);
    expect(route.reachesTarget).toBe(true);
    expect(route.plan.isBuildable).toBe(true);
    expect(route.plan.routeTiles).not.toContainEqual(at(4, 2));
    expect(route.plan.routeTiles[route.plan.routeTiles.length - 1]).toEqual(at(8, 2));
    expectLayable(ground, {}, route.plan.routeTiles);
  });

  it('lays a round-trip drag as the first loop', () => {
    const ground = flatGround(14, 10);
    const route = routeTrack(ground, {}, { from: at(2, 2), through: [at(10, 2), at(10, 7), at(2, 7)], to: at(2, 3) }, settings);
    expect(route.plan.kind).toBe('firstLoop');
    expect(route.reachesTarget).toBe(true);
    expectLayable(ground, {}, route.plan.routeTiles);
  });

  it('runs a diagonal drag as one bend, never a staircase', () => {
    const route = routeTrack(flatGround(12, 12), {}, { from: at(1, 1), to: at(9, 9) }, settings);
    expect(route.plan.isBuildable).toBe(true);
    expect(bendsIn(route.plan.routeTiles)).toBe(1);
  });

  it('bridges a river rather than refusing', () => {
    const ground = groundFromRows(['000~~000', '000~~000', '000~~000', '000~~000']);
    const route = routeTrack(ground, {}, { from: at(0, 1), to: at(7, 1) }, settings);
    expect(route.reachesTarget).toBe(true);
    expect(route.plan.bridges).toHaveLength(1);
    expectLayable(ground, {}, route.plan.routeTiles);
  });

  it('climbs a hill by a gentle way round when straight up is too steep', () => {
    const ground = groundFromRows(['0000000', '0003000', '0003000', '0001000', '0000000']);
    const route = routeTrack(ground, {}, { from: at(0, 1), to: at(6, 1) }, settings);
    expect(route.reachesTarget).toBe(true);
    expect(route.plan.steepestClimbLevels).toBeLessThanOrEqual(1);
    expectLayable(ground, {}, route.plan.routeTiles);
  });

  it('crosses a road square-on as a level crossing', () => {
    const ground: TrackGround = { ...flatGround(9, 7), roadAt: (tile) => (tile.column === 4 ? 'straightAlongColumn' : null) };
    const route = routeTrack(ground, {}, { from: at(1, 1), to: at(7, 5) }, settings);
    expect(route.reachesTarget).toBe(true);
    const crossing = route.plan.newTiles.filter((trackTile) => trackTile.hasLevelCrossing);
    expect(crossing).toHaveLength(1);
    expectLayable(ground, {}, route.plan.routeTiles);
  });

  it('follows the finger round the side of an obstacle it was dragged past', () => {
    const ground = groundFromRows(['000000000', '000000000', '000BBB000', '000000000', '000000000']);
    const above = routeTrack(ground, {}, { from: at(0, 2), to: at(8, 2), through: [at(4, 0)] }, settings);
    const below = routeTrack(ground, {}, { from: at(0, 2), to: at(8, 2), through: [at(4, 4)] }, settings);
    expect(above.plan.routeTiles.some((tile) => tile.row < 2)).toBe(true);
    expect(below.plan.routeTiles.some((tile) => tile.row > 2)).toBe(true);
  });

  it('gives the same route for the same drag', () => {
    const ground = groundFromRows(['00000000', '00B00~00', '0000~~00', '00000000']);
    const request = { from: at(0, 0), to: at(7, 3), through: [at(3, 2)] };
    expect(routeTrack(ground, {}, request, settings)).toEqual(routeTrack(ground, {}, request, settings));
  });
});

describe('joining the railway', () => {
  it('carries the line on from the end the drag starts beside', () => {
    const ground = flatGround(14, 7);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 3], [5, 3]));
    const route = routeTrack(ground, railways, { from: at(5, 2), to: at(11, 3) }, settings);
    expect(route.plan.kind).toBe('extendMainLine');
    expect(route.plan.startsFrom).toEqual(at(5, 3));
    expectLayable(ground, railways, route.plan.routeTiles);
  });

  it('branches off the nearest straight piece when aimed at a curve', () => {
    const ground = flatGround(14, 12);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 2], [8, 2], [8, 9]));
    const route = routeTrack(ground, railways, { from: at(8, 2), to: at(12, 0) }, settings);
    expect(route.plan.kind).toBe('newBranch');
    expect(route.plan.isBuildable).toBe(true);
    const junction = route.plan.startsFrom;
    expect(junction).not.toEqual(at(8, 2));
    expectLayable(ground, railways, route.plan.routeTiles);
  });

  it('closes the loop when dragged from one end of the line to the other', () => {
    const ground = flatGround(14, 12);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([2, 2], [10, 2], [10, 8]));
    const route = routeTrack(ground, railways, { from: at(2, 2), to: at(10, 8) }, settings);
    expect(route.plan.kind).toBe('closeLoop');
    expect(route.reachesTarget).toBe(true);
    const copy = structuredClone(railways);
    const laid = layTrack(ground, copy, route.plan.routeTiles, settings, idIssuer());
    expect(laid.laid && laid.railway.mainLine.isLoop).toBe(true);
  });

  it('turns round a drag drawn from open ground towards the railway', () => {
    const ground = flatGround(14, 7);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 3], [5, 3]));
    const route = routeTrack(ground, railways, { from: at(12, 3), to: at(5, 3) }, settings);
    expect(route.plan.startsFrom).toEqual(at(5, 3));
    expect(route.plan.routeTiles[route.plan.routeTiles.length - 1]).toEqual(at(12, 3));
  });

  it('keeps a station at the end of the line on straight track', () => {
    const ground = flatGround(14, 9);
    const railways: Record<string, Railway> = {};
    const railway = lay(ground, railways, path([1, 4], [5, 4]));
    railway.stations['railwayStation-1'] = { id: 'railwayStation-1', tile: at(5, 4), storage: {} };
    const route = routeTrack(ground, railways, { from: at(5, 4), to: at(9, 0) }, settings);
    expect(route.plan.routeTiles[1]).toEqual(at(6, 4));
    expectLayable(ground, railways, route.plan.routeTiles);
    expect(trackPiecesOf(railway).length).toBeGreaterThan(0);
  });
});

describe('when the target cannot be reached', () => {
  it('offers the route to the shore and says the water is too wide', () => {
    const ground = groundFromRows(['000~~~~~~000', '000~~~~~~000', '000~~~~~~000']);
    const route = routeTrack(ground, {}, { from: at(0, 1), to: at(10, 1) }, settings);
    expect(route.reachesTarget).toBe(false);
    expect(route.stop?.reason).toBe('waterTooWide');
    expect(route.plan.isBuildable).toBe(true);
    expect(route.plan.routeTiles[route.plan.routeTiles.length - 1]?.column).toBe(2);
    expect(route.stop?.causeTile?.column).toBe(3);
  });

  it('names the true cause, not the first thing on the straight line', () => {
    // A building stands between the ends, but the way round it is open; the climb onto the plateau is what stops the route.
    const ground = groundFromRows(['0000000000', '00B0003333', '0000003333', '0000003333']);
    const route = routeTrack(ground, {}, { from: at(0, 1), to: at(8, 2) }, settings);
    expect(route.stop?.reason).toBe('tooSteep');
    expect(route.stop?.causeTile?.column).toBe(6);
  });

  it('offers the part the island can pay for, which is buildable as it stands', () => {
    const ground = flatGround(20, 3);
    const available = { wood: 10, stone: 5 };
    const route = routeTrack(ground, {}, { from: at(0, 1), to: at(19, 1) }, settings, { availableResources: available });
    expect(route.stop?.reason).toBe('cannotAffordMore');
    expect(route.plan.isBuildable).toBe(true);
    expect(route.plan.lengthTiles).toBe(5);
  });

  it('refuses with a typed reason only when nothing at all can be built', () => {
    const route = routeTrack(flatGround(6, 3), {}, { from: at(0, 1), to: at(5, 1) }, settings, { availableResources: {} });
    expect(route.plan.isBuildable).toBe(false);
    expect(route.plan.refusals[0]?.reason).toBe('cannotAfford');
  });
});
