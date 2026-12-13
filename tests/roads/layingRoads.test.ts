// "Roads are cheap paths drawn the same way as track. They may climb slopes,
// cross water on small bridges, and cross track at right angles."
// (docs/GAME_DESIGN.md section 8, "Roads, carts and walking")

import { describe, expect, it } from 'vitest';
import { planRoad } from '../../src/simulation/roads/roadPlanning';
import { layRoad, roadBuildSteps } from '../../src/simulation/roads/layRoad';
import { removeRoad } from '../../src/simulation/roads/roadRemoval';
import { roadAlignmentAt, roadAlignmentLookup } from '../../src/simulation/roads/roadAlignment';
import { createEmptyRoadNetwork, hasRoad } from '../../src/simulation/roads/roadState';
import { gameData } from '../../src/game-data';
import { everyTrackTile } from '../../src/simulation/loopRailway';
import { planCircuit } from '../../src/simulation/loopRailway/circuitPlanning';
import { createEmptyLoopRailway } from '../../src/simulation/loopRailway/loopRailwayState';
import type { TileCoordinate } from '../../src/simulation/GameState';
import { at, flatRows, homeIslandId, layLoop, path, rectangleLoop, road, roadWorld, settings } from './roadTestGround';

describe('drawing a road', () => {
  it('reports length and cost, and charges only for new tiles', () => {
    const world = roadWorld(flatRows(10, 4));
    const plan = planRoad(world.ground, world.roads, path([1, 1], [6, 1]), settings);
    expect(plan).toMatchObject({ isBuildable: true, lengthTiles: 6, cost: { stone: 6 }, islandId: 'island-home' });
    road(world, path([1, 1], [6, 1]));
    const again = planRoad(world.ground, world.roads, path([4, 1], [8, 1]), settings);
    expect(again.cost).toEqual({ stone: 2 });
    expect(planRoad(world.ground, world.roads, path([2, 1], [5, 1]), settings).refusals).toEqual([{ reason: 'nothingNew' }]);
  });

  it('forgives a quick drag that skips tiles and a little wobble', () => {
    const world = roadWorld(flatRows(10, 4));
    const plan = planRoad(world.ground, world.roads, [at(1, 1), at(4, 1), at(5, 1), at(4, 1), at(5, 1), at(7, 1)], settings);
    expect(plan.routeTiles).toEqual(path([1, 1], [7, 1]));
  });

  it('may branch from and loop back onto existing road', () => {
    const world = roadWorld(flatRows(10, 8));
    road(world, path([1, 1], [6, 1], [6, 5], [1, 5], [1, 1]));
    road(world, path([3, 1], [3, 5]));
    expect(hasRoad(world.roads, at(3, 3))).toBe(true);
    expect(roadAlignmentAt(world.roads, at(3, 1))).toBe('bendOrJunction');
    expect(roadAlignmentAt(world.roads, at(3, 3))).toBe('straightAlongColumn');
  });

  it('refuses buildings, other islands and tiles promised to building jobs, naming the tile', () => {
    const world = roadWorld(['00B00ii']);
    expect(planRoad(world.ground, world.roads, path([0, 0], [4, 0]), settings).refusals).toEqual([{ reason: 'throughBuilding', tile: at(2, 0) }]);
    expect(planRoad(world.ground, world.roads, path([3, 0], [6, 0]), settings).refusals).toEqual([
      { reason: 'offTheIsland', tile: at(5, 0) },
      { reason: 'offTheIsland', tile: at(6, 0) },
    ]);
    const reserved = { ...world.ground, reservedTileKeys: new Set(['1,0']) };
    expect(planRoad(reserved, world.roads, path([0, 0], [1, 0]), settings).refusals).toEqual([{ reason: 'tileReserved', tile: at(1, 0) }]);
  });

  it('checks affordability', () => {
    const world = roadWorld(flatRows(10, 2));
    const plan = planRoad(world.ground, world.roads, path([0, 0], [5, 0]), settings, { availableResources: { stone: 4 } });
    expect(plan.refusals).toEqual([{ reason: 'cannotAfford', missingResources: { stone: 2 } }]);
  });
});

describe('removing road', () => {
  it('takes any road tiles away, splitting a road freely, with the whole cost back', () => {
    const world = roadWorld(flatRows(12, 3));
    road(world, path([0, 1], [9, 1]));
    expect(removeRoad(world.roads, world.railways, path([3, 1], [6, 1]), settings)).toMatchObject({ removed: true, refund: { stone: 4 } });
    expect(hasRoad(world.roads, at(2, 1)) && hasRoad(world.roads, at(7, 1))).toBe(true);
    expect(removeRoad(world.roads, world.railways, [at(4, 1)], settings)).toEqual({ removed: false, refusal: 'noRoadHere' });
  });
});

describe('roads climb at most one level per tile', () => {
  it('climbs a gentle slope and refuses a steep face, naming the levels', () => {
    const world = roadWorld(['0123', '0133']);
    expect(planRoad(world.ground, world.roads, path([0, 0], [3, 0]), settings)).toMatchObject({ isBuildable: true, steepestClimbLevels: 1 });
    expect(planRoad(world.ground, world.roads, path([0, 1], [3, 1]), settings).refusals).toEqual([{ reason: 'tooSteep', tile: at(2, 1), fromLevel: 1, toLevel: 3 }]);
  });
});

describe('roads cross water on small bridges', () => {
  it('builds a straight, level bridge of up to two tiles at bridge cost', () => {
    const world = roadWorld(['00~~00']);
    const plan = planRoad(world.ground, world.roads, path([0, 0], [5, 0]), settings);
    expect(plan.isBuildable).toBe(true);
    expect(plan.bridges).toEqual([{ fromBank: at(1, 0), toBank: at(4, 0), spanTiles: 2 }]);
    expect(plan.cost).toEqual({ stone: 4 + 2 * 2, wood: 2 * 4 });
  });

  it('refuses a span too long, a bend over water, uneven banks and a bridge to nowhere', () => {
    expect(planRoad(roadWorld(['00~~~00']).ground, createEmptyRoadNetwork(), path([0, 0], [6, 0]), settings).refusals).toEqual([
      { reason: 'bridgeTooLong', tile: at(4, 0), spanTiles: 3, longestSpanTiles: 2 },
    ]);
    const bend = roadWorld(['0~~', '~~0', '000']);
    expect(planRoad(bend.ground, bend.roads, [at(0, 0), at(1, 0), at(1, 1), at(2, 1)], settings).refusals[0]).toMatchObject({ reason: 'bridgeNotStraight' });
    expect(planRoad(roadWorld(['0~~1']).ground, createEmptyRoadNetwork(), path([0, 0], [3, 0]), settings).refusals).toEqual([
      { reason: 'bridgeNotLevel', tile: at(3, 0), fromLevel: 0, toLevel: 1 },
    ]);
    expect(planRoad(roadWorld(['00~~']).ground, createEmptyRoadNetwork(), path([0, 0], [3, 0]), settings).refusals).toEqual([
      { reason: 'bridgeHasNoFarBank', tile: at(3, 0) },
    ]);
  });

  it('removing any part of a bridge takes the whole bridge, with its whole cost back', () => {
    const world = roadWorld(['00~~00']);
    road(world, path([0, 0], [5, 0]));
    const result = removeRoad(world.roads, world.railways, [at(2, 0)], settings);
    expect(result).toMatchObject({ removed: true, refund: { wood: 8, stone: 4 } });
    expect(hasRoad(world.roads, at(3, 0))).toBe(false);
    expect(hasRoad(world.roads, at(1, 0))).toBe(true);
  });
});

describe('roads cross track only at right angles, on plain straight track', () => {
  function worldWithTrack() {
    const world = roadWorld(flatRows(12, 12));
    layLoop(world, rectangleLoop(1, 3, 10, 9));
    return world;
  }

  it('crosses straight over and marks the level crossing on the railway', () => {
    const world = worldWithTrack();
    const result = layRoad(world.ground, world.roads, path([5, 1], [5, 5]), settings);
    expect(result.laid).toBe(true);
    const crossing = () => everyTrackTile(world.railways[homeIslandId] ?? createEmptyLoopRailway(homeIslandId)).find((track) => track.tile.column === 5 && track.tile.row === 3);
    expect(crossing()?.hasLevelCrossing).toBe(true);
    removeRoad(world.roads, world.railways, [at(5, 3)], settings);
    expect(crossing()?.hasLevelCrossing).toBe(false);
  });

  it('refuses a crossing at an angle, ending on the track, at a corner, or beside another crossing', () => {
    const world = worldWithTrack();
    expect(planRoad(world.ground, world.roads, [at(4, 2), at(4, 3), at(5, 3), at(5, 4)], settings).refusals[0]).toEqual({ reason: 'trackCrossingNotSquare', tile: at(4, 3) });
    expect(planRoad(world.ground, world.roads, path([4, 1], [4, 3]), settings).refusals).toEqual([{ reason: 'trackCrossingNotSquare', tile: at(4, 3) }]);
    expect(planRoad(world.ground, world.roads, [at(1, 1), at(1, 2), at(1, 3), at(0, 3)], settings).refusals).toEqual([{ reason: 'trackCrossingNotOnPlainTrack', tile: at(1, 3) }]);
    road(world, path([5, 1], [5, 5]));
    expect(planRoad(world.ground, world.roads, path([6, 1], [6, 5]), settings).refusals).toEqual([{ reason: 'trackCrossingNextToCrossing', tile: at(6, 3) }]);
  });

  it('tells track planning which way roads run, so new track crosses them square', () => {
    const world = roadWorld(flatRows(12, 7));
    road(world, path([5, 0], [5, 6]));
    const trackGround = { map: world.ground.map, heights: world.ground.heights, roadAt: roadAlignmentLookup(world.roads) };
    const planLoop = (routeTiles: readonly TileCoordinate[]) =>
      planCircuit(trackGround, createEmptyLoopRailway(homeIslandId), { kind: 'firstLoop', routeTiles, returnLegTileKeys: new Set<string>() }, gameData.railway);
    const square = planLoop(rectangleLoop(1, 2, 10, 4));
    expect(square.isBuildable).toBe(true);
    expect(square.pieces.filter((piece) => piece.tile.column === 5).map((piece) => piece.hasLevelCrossing)).toEqual([true, true]);
    expect(planLoop(rectangleLoop(5, 1, 8, 5)).isBuildable).toBe(false);
  });
});

describe('roads are built tile by tile from the end nearest existing road', () => {
  it('orders the steps from existing road, a bridge with its far bank as one step', () => {
    const world = roadWorld(['0000~~000']);
    road(world, [at(8, 0)]);
    const plan = planRoad(world.ground, world.roads, path([0, 0], [7, 0]), settings);
    const steps = roadBuildSteps(plan, world.roads, settings);
    expect(steps.map((step) => step.tiles)).toEqual([[at(7, 0)], [at(6, 0)], [at(5, 0), at(4, 0), at(3, 0)], [at(2, 0)], [at(1, 0)], [at(0, 0)]]);
    expect(steps[2]?.buildSeconds).toBe(2 * settings.roadBridgeBuildSecondsPerTile + settings.roadBuildSecondsPerTile);
    for (const step of steps) {
      expect(layRoad(world.ground, world.roads, step.routeTiles, settings).laid).toBe(true);
    }
    expect(world.roads.revision).toBe(1 + steps.length);
  });
});
