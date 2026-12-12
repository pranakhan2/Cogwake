// "Workers walk faster on roads and slower uphill off-road. Walking range is
// measured in time, so roads extend how far people can live from work,
// stations and food." (docs/GAME_DESIGN.md section 8) Also the travel rules
// carts share: water, steep faces, buildings and stations.

import { describe, expect, it } from 'vitest';
import { buildTravelGrid } from '../../src/simulation/roads/travelGrid';
import { pathTo, quickestPath, secondsTo, tilesWithin, travelReachFrom } from '../../src/simulation/roads/travelSearch';
import { pointAtSeconds, reversedPath, totalSeconds } from '../../src/simulation/roads/timedPath';
import { walkingReachFrom, walkingSecondsTo, walkTo } from '../../src/simulation/roads/walking';
import { placeStation } from '../../src/simulation/railway/stations';
import { idIssuer, lay, settings as railSettings } from '../railway/railwayTestGround';
import { at, flatRows, homeIslandId, path, place, road, roadWorld, settings, type RoadWorld } from './roadTestGround';

const gridOf = (world: RoadWorld) =>
  buildTravelGrid({ map: world.ground.map, heights: world.ground.heights, roads: world.roads, railway: world.railways[homeIslandId] ?? null }, homeIslandId);
const walk = settings.walkingPace;

describe('walking takes time, and roads make it quicker', () => {
  it('walks twice as fast along a road', () => {
    const world = roadWorld(flatRows(14, 3));
    const offRoad = walkingSecondsTo(walkingReachFrom(gridOf(world), at(1, 1), settings, 100), at(11, 1));
    road(world, path([1, 1], [11, 1]));
    const onRoad = walkingSecondsTo(walkingReachFrom(gridOf(world), at(1, 1), settings, 100), at(11, 1));
    expect(offRoad).toBeCloseTo(10 / walk.offRoadTilesPerSecond);
    expect(onRoad).toBeCloseTo(10 / walk.onRoadTilesPerSecond);
  });

  it('measures walking range in seconds, so a road lets people reach farther', () => {
    const world = roadWorld(flatRows(30, 3));
    const farthest = (grid: ReturnType<typeof gridOf>) => Math.max(...tilesWithin(walkingReachFrom(grid, at(0, 1), settings)).map((tile) => tile.column));
    expect(farthest(gridOf(world))).toBe(Math.floor(settings.walkingRangeSeconds * walk.offRoadTilesPerSecond));
    road(world, path([0, 1], [29, 1]));
    expect(farthest(gridOf(world))).toBe(Math.floor(settings.walkingRangeSeconds * walk.onRoadTilesPerSecond));
  });

  it('is slower over a slope off-road, the same up or down, and not slowed on a road', () => {
    const world = roadWorld(['0011', '0011']);
    const grid = gridOf(world);
    const up = secondsTo(travelReachFrom(grid, at(0, 0), walk, 100), at(3, 0));
    const down = secondsTo(travelReachFrom(grid, at(3, 0), walk, 100), at(0, 0));
    expect(up).toBeCloseTo((2 + 1 / walk.offRoadSlopeSpeedFactor) / walk.offRoadTilesPerSecond);
    expect(down).toBeCloseTo(up ?? 0);
    road(world, path([0, 0], [3, 0]));
    expect(secondsTo(travelReachFrom(gridOf(world), at(0, 0), walk, 100), at(3, 0))).toBeCloseTo(3 / walk.onRoadTilesPerSecond);
  });

  it('cannot climb a steep face off-road, and goes round it', () => {
    const world = roadWorld(['020', '020', '000']);
    const path = quickestPath(gridOf(world), at(0, 0), at(2, 0), walk);
    expect(path?.tiles.some((tile) => tile.column === 1 && tile.row < 2)).toBe(false);
    const walled = roadWorld(['020', '020', '020']);
    expect(quickestPath(gridOf(walled), at(0, 0), at(2, 0), walk)).toBeNull();
  });

  it('never crosses water except by a road bridge', () => {
    const world = roadWorld(['00~00']);
    expect(quickestPath(gridOf(world), at(0, 0), at(4, 0), walk)).toBeNull();
    road(world, path([0, 0], [4, 0]));
    expect(quickestPath(gridOf(world), at(0, 0), at(4, 0), walk)?.tiles).toEqual(path([0, 0], [4, 0]));
  });

  it('steps diagonally (√2 long) but never cuts a corner past water or a building', () => {
    const world = roadWorld(['00', '00', '~0']);
    expect(secondsTo(travelReachFrom(gridOf(world), at(0, 0), walk, 100), at(1, 1))).toBeCloseTo(Math.SQRT2 / walk.offRoadTilesPerSecond);
    expect(quickestPath(gridOf(world), at(0, 1), at(1, 2), walk)?.tiles).toEqual([at(0, 1), at(1, 1), at(1, 2)]);
  });

  it('gives the same time both ways, and positions along a timed path', () => {
    const world = roadWorld(['00110', '00110', '00000']);
    road(world, path([0, 2], [4, 2]));
    const there = quickestPath(gridOf(world), at(0, 0), at(4, 0), walk);
    const back = quickestPath(gridOf(world), at(4, 0), at(0, 0), walk);
    expect(totalSeconds(back ?? { tiles: [], secondsAtTile: [] })).toBeCloseTo(totalSeconds(there ?? { tiles: [], secondsAtTile: [] }));
    const reversed = there === null ? null : reversedPath(there);
    expect(reversed?.tiles[0]).toEqual(at(4, 0));
    const halfway = there === null ? null : pointAtSeconds(there, (there.secondsAtTile[1] ?? 0) / 2);
    expect(Math.hypot(halfway?.heading.column ?? 0, halfway?.heading.row ?? 0)).toBeCloseTo(1);
  });
});

describe('buildings and stations are reached from the tiles beside them', () => {
  it('walks round buildings, and enters one only across an edge', () => {
    const world = roadWorld(flatRows(5, 3));
    place(world, 'house', 'other', at(2, 1));
    const grid = gridOf(world);
    const through = quickestPath(grid, at(0, 1), at(4, 1), walk);
    expect(through?.tiles.some((tile) => tile.column === 2 && tile.row === 1)).toBe(false);
    const toHouse = walkTo(walkingReachFrom(grid, at(0, 0), settings), at(2, 1));
    const lastStep = toHouse?.tiles.slice(-2) ?? [];
    expect(Math.abs((lastStep[0]?.column ?? 0) - 2) + Math.abs((lastStep[0]?.row ?? 0) - 1)).toBe(1);
  });

  it('reaches a station on track only from its platform sides, never along the rails', () => {
    const world = roadWorld(['000000000', '~~~~~~~~0', '000000000']);
    const railway = lay({ map: world.ground.map, heights: world.ground.heights }, world.railways, path([0, 0], [6, 0]));
    placeStation(railway, at(3, 0), railSettings, idIssuer());
    const grid = gridOf(world);
    const reach = travelReachFrom(grid, at(3, 0), walk, 100);
    const firstSteps = [...reach.previousByIndex.entries()].filter(([, from]) => from === 3).map(([to]) => to);
    expect(firstSteps).toEqual([]);
    const fromBelow = roadWorld(flatRows(9, 3));
    const lowerRailway = lay({ map: fromBelow.ground.map, heights: fromBelow.ground.heights }, fromBelow.railways, path([0, 0], [6, 0]));
    placeStation(lowerRailway, at(3, 0), railSettings, idIssuer());
    const toStation = pathTo(travelReachFrom(gridOf(fromBelow), at(3, 2), walk, 100), at(3, 0));
    expect(toStation?.tiles).toEqual([at(3, 2), at(3, 1), at(3, 0)]);
  });

  it('lets carts cross a railway line but never run along it, while walkers may follow the track', () => {
    // A strip one tile wide between water: the only way along it is the track itself.
    const world = roadWorld(['~~~~~~~~~', '000000000', '~~~~~~~~~']);
    lay({ map: world.ground.map, heights: world.ground.heights }, world.railways, path([1, 1], [7, 1]));
    const grid = gridOf(world);
    expect(secondsTo(travelReachFrom(grid, at(0, 1), walk, 100), at(8, 1))).not.toBeNull();
    expect(secondsTo(travelReachFrom(grid, at(0, 1), settings.carts.pace, 100), at(8, 1))).toBeNull();
    const across = roadWorld(flatRows(3, 3));
    lay({ map: across.ground.map, heights: across.ground.heights }, across.railways, path([0, 1], [2, 1]));
    expect(secondsTo(travelReachFrom(gridOf(across), at(1, 0), settings.carts.pace, 100), at(1, 2))).toBeCloseTo(2 / settings.carts.pace.offRoadTilesPerSecond);
  });
});
