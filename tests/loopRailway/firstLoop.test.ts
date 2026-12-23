// The island's first track is drawn by hand, a stretch at a time, along the
// finger's trail. It stays dormant (no trains, no direction) until the line
// comes back round to where it began; then it wakes as a clockwise one-way
// loop and the free first train arrives (docs/LOOP_RAILWAY.md, "Laying
// track").

import { describe, expect, it } from 'vitest';
import { dormantLineThrough } from '../../src/simulation/loopRailway/dormantLines';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { planStretch } from '../../src/simulation/loopRailway/stretchPlanning';
import { routeStretch } from '../../src/simulation/loopRailway/stretchRouting';
import { finishStretchStep, layStretch, stretchBuildSteps } from '../../src/simulation/loopRailway/stretchWorks';
import { stepFrom, tileKey } from '../../src/simulation/railway/tileSteps';
import type { TileCoordinate } from '../../src/simulation/world/worldState';
import { emptyHomeRailway, flatGround, groundFromRows, idIssuer, layFinishedStretch, layFirstLoop, rectangleRing, settings, tile } from './loopTestGround';

/** Twice the signed area of the loop in service, following its exits: positive when clockwise on screen (rows run down). */
function twiceSignedAreaOfTrack(track: Record<string, { tile: TileCoordinate; exitEdges: string[] }>): number {
  return Object.values(track).reduce((total, trackTile) => {
    const next = stepFrom(trackTile.tile, trackTile.exitEdges[0] as 'north');
    return total + trackTile.tile.column * next.row - next.column * trackTile.tile.row;
  }, 0);
}

describe('drawing track by hand', () => {
  const ground = flatGround(30, 20);

  it('lays the finger’s own trail, with no way back the finger did not draw', () => {
    const route = routeStretch(ground, emptyHomeRailway(), { from: tile(5, 10), to: tile(20, 10), through: [tile(10, 10), tile(15, 10)] }, settings);
    expect(route.plan.isBuildable).toBe(true);
    expect(route.reachesTarget).toBe(true);
    expect(route.plan.newTiles.map((trackTile) => trackTile.tile.row).every((row) => row === 10)).toBe(true);
    expect(route.plan.lengthTiles).toBe(16);
    expect(route.plan.outlook?.kind).toBe('staysDormant');
    expect(route.plan.outlook?.kind === 'staysDormant' ? route.plan.outlook.openEnds.map(tileKey).sort() : []).toEqual(['20,10', '5,10']);
  });

  it('follows a bend where the finger turned', () => {
    const route = routeStretch(ground, emptyHomeRailway(), { from: tile(5, 5), to: tile(15, 14), through: [tile(10, 5), tile(15, 5), tile(15, 10)] }, settings);
    const keys = new Set(route.plan.newTiles.map((trackTile) => tileKey(trackTile.tile)));
    expect(keys.has('15,5') && keys.has('10,5') && keys.has('15,10')).toBe(true);
  });

  it('is dormant once built: no track in service, no trains', () => {
    const railway = emptyHomeRailway();
    layFinishedStretch(ground, railway, Array.from({ length: 10 }, (_unused, index) => tile(5 + index, 10)), idIssuer());
    expect(Object.keys(railway.track)).toHaveLength(0);
    expect(Object.keys(railway.dormantTrack)).toHaveLength(10);
    expect(Object.keys(railway.trains)).toHaveLength(0);
    expect(dormantLineThrough(railway.dormantTrack, railway.track, tile(7, 10))?.openEnds).toEqual([tile(5, 10), tile(14, 10)]);
  });

  it('carries on from an open end of dormant track', () => {
    const railway = emptyHomeRailway();
    layFinishedStretch(ground, railway, Array.from({ length: 6 }, (_unused, index) => tile(5 + index, 10)), idIssuer());
    const route = routeStretch(ground, railway, { from: tile(10, 10), to: tile(10, 16), through: [tile(10, 13)] }, settings);
    expect(route.plan.startsOn).toEqual({ tile: tile(10, 10), isInService: false });
    expect(route.plan.isBuildable).toBe(true);
  });

  it('never lays track on another island', () => {
    const rows = ['~~~~~~~~~~~~', '~0000000000~', '~0000000000~', '~0000000000~', '~0000000000~', '~~~~~~~~~~~~', '~~~~~~~~~~~~', '~~~~~~~~~~~~', '~iiiiiiiiii~', '~iiiiiiiiii~', '~~~~~~~~~~~~'];
    const islands = groundFromRows(rows);
    const fromHome = routeStretch(islands, emptyHomeRailway(), { from: tile(2, 2), to: tile(8, 9) }, settings);
    expect(fromHome.reachesTarget).toBe(false);
    expect(fromHome.plan.newTiles.every((trackTile) => trackTile.tile.row <= 4)).toBe(true);
    const onOther = routeStretch(islands, emptyHomeRailway(), { from: tile(2, 9), to: tile(8, 9) }, settings);
    expect(onOther.plan.isBuildable).toBe(false);
  });

  it('is cut back to what the island can pay for, and says so', () => {
    const route = routeStretch(flatGround(40, 20), emptyHomeRailway(), { from: tile(3, 10), to: tile(35, 10) }, settings, { availableResources: { wood: 40 } });
    expect(route.stop?.reason).toBe('cannotAffordMore');
    expect(route.plan.isBuildable).toBe(true);
    expect(route.plan.lengthTiles * (settings.track.trackCostPerTile.wood ?? 0)).toBeLessThanOrEqual(40);
  });
});

describe('the first loop wakes', () => {
  const ground = flatGround(30, 20);

  it('when one drag comes back round to where it began', () => {
    const request = { from: tile(5, 5), to: tile(5, 6), through: [tile(10, 5), tile(15, 5), tile(15, 9), tile(15, 12), tile(10, 12), tile(5, 12), tile(5, 9)] };
    const route = routeStretch(ground, emptyHomeRailway(), request, settings);
    expect(route.plan.isBuildable).toBe(true);
    expect(route.plan.outlook?.kind).toBe('wakes');
    const keys = new Set(route.plan.newTiles.map((trackTile) => tileKey(trackTile.tile)));
    expect(keys.has('15,5') && keys.has('15,12') && keys.has('5,12')).toBe(true);
  });

  it('only once the builders have laid it all, clockwise, and brings the free first train once', () => {
    const railway = emptyHomeRailway();
    const issueId = idIssuer();
    const ring = rectangleRing(3, 3, 12, 9);
    const result = layStretch(ground, railway, [...ring, ring[0] ?? tile(3, 3)], settings, issueId);
    if (!result.laid) {
      throw new Error('refused');
    }
    expect(result.plan.outlook?.kind).toBe('wakes');
    expect(result.steps).toEqual(stretchBuildSteps(result.plan.newTiles, settings));
    const [lastStep, ...earlierSteps] = [...result.steps].reverse();
    for (const step of earlierSteps.reverse()) {
      expect(finishStretchStep(railway, result.stretch.id, step.tiles.map((trackTile) => trackTile.tile), settings, issueId, 1)).toEqual([]);
      expect(Object.keys(railway.track)).toHaveLength(0);
    }
    const events = finishStretchStep(railway, result.stretch.id, lastStep?.tiles.map((trackTile) => trackTile.tile) ?? [], settings, issueId, 99);
    expect(events.map((event) => event.kind)).toEqual(['trackWoke', 'firstTrainGranted']);
    expect(Object.keys(railway.track)).toHaveLength(30);
    expect(Object.keys(railway.dormantTrack)).toHaveLength(0);
    expect(findNetworkProblems(railway)).toEqual([]);
    expect(twiceSignedAreaOfTrack(railway.track)).toBeGreaterThan(0);
    expect(Object.keys(railway.trains)).toHaveLength(1);
    expect(railway.firstTrainGrant?.grantedAtTick).toBe(99);
  });

  it('when a line drawn in several stretches is brought back round to its start', () => {
    const railway = emptyHomeRailway();
    const issueId = idIssuer();
    const ring = rectangleRing(3, 3, 12, 9);
    expect(layFinishedStretch(ground, railway, ring.slice(0, 12), issueId)).toEqual([]);
    expect(layFinishedStretch(ground, railway, ring.slice(11, 22), issueId)).toEqual([]);
    const events = layFinishedStretch(ground, railway, [...ring.slice(21), ring[0] ?? tile(3, 3)], issueId);
    expect(events.map((event) => event.kind)).toEqual(['trackWoke', 'firstTrainGranted']);
    expect(Object.keys(railway.track)).toHaveLength(30);
  });

  it.each([1, 2, 3])('when a line left %i tiles short of its start is drawn on from its open end', (tilesShort) => {
    const railway = emptyHomeRailway();
    const issueId = idIssuer();
    const ring = rectangleRing(3, 3, 12, 9);
    layFinishedStretch(ground, railway, ring.slice(0, ring.length - tilesShort), issueId);
    const openEnd = ring[ring.length - tilesShort - 1] ?? tile(3, 3);
    const route = routeStretch(ground, railway, { from: openEnd, to: tile(3, 3) }, settings);
    expect(route.plan.lengthTiles).toBe(tilesShort);
    expect(route.plan.outlook?.kind).toBe('wakes');
  });

  it('stays dormant, saying why, when the loop is too short', () => {
    const plan = planStretch(flatGround(10, 10), emptyHomeRailway(), [...rectangleRing(2, 2, 4, 4), tile(2, 2)], settings);
    expect(plan.isBuildable).toBe(true);
    expect(plan.outlook).toMatchObject({ kind: 'cannotWake', refusal: { reason: 'loopTooShort' } });
    const railway = emptyHomeRailway();
    layFinishedStretch(flatGround(10, 10), railway, plan.lineTiles, idIssuer());
    expect(Object.keys(railway.track)).toHaveLength(0);
    expect(Object.keys(railway.dormantTrack)).toHaveLength(8);
  });

  it('a second ring of its own does not wake: it must join the railway', () => {
    const railway = emptyHomeRailway();
    const issueId = idIssuer();
    layFirstLoop(ground, railway, rectangleRing(2, 2, 10, 8), issueId);
    const plan = planStretch(ground, railway, [...rectangleRing(14, 2, 22, 8), tile(14, 2)], settings);
    expect(plan.outlook).toMatchObject({ kind: 'cannotWake', refusal: { reason: 'notJoinedToTheRailway' } });
  });
});

describe('bridges, climbs and level crossings', () => {
  // A ring round rows 2 to 6 crosses a two-wide channel, a road running down
  // column 14 and a hill one level up.
  const rows = [
    '~~~~~~~~~~~~~~~~~~~~',
    '~000000~~00000|0000~',
    '~000000~~00000|0000~',
    '~000000~~00000|0000~',
    '~000000~~00000|0000~',
    '~011110~~00000|0000~',
    '~011110~~00000|0000~',
    '~000000~~00000|0000~',
    '~000000~~00000|0000~',
    '~~~~~~~~~~~~~~~~~~~~',
  ];
  const ground = groundFromRows(rows);

  it('bridges straight over water, climbs one level and crosses a road square-on', () => {
    const plan = planStretch(ground, emptyHomeRailway(), [...rectangleRing(2, 2, 17, 6), tile(2, 2)], settings);
    expect(plan.refusals).toEqual([]);
    expect(plan.bridges.length).toBe(2);
    expect(plan.newTiles.filter((trackTile) => trackTile.isBridge).map((trackTile) => tileKey(trackTile.tile)).sort()).toEqual(['7,2', '7,6', '8,2', '8,6']);
    expect(plan.newTiles.filter((trackTile) => trackTile.hasLevelCrossing).map((trackTile) => tileKey(trackTile.tile)).sort()).toEqual(['14,2', '14,6']);
    expect(plan.steepestClimbLevels).toBe(1);
  });

  it('refuses a line that runs along the road', () => {
    const plan = planStretch(ground, emptyHomeRailway(), [tile(14, 2), tile(14, 3), tile(14, 4)], settings);
    expect(plan.refusals.some((refusal) => refusal.reason === 'roadCrossingNotSquare')).toBe(true);
  });

  it('refuses a line that takes the last open side of a building, and allows one that leaves a side', () => {
    const withBuilding = groundFromRows(['~~~~~~~~~~', '~00000000~', '~00000000~', '~000B0000~', '~00000000~', '~00000000~', '~~~~~~~~~~']);
    const around = planStretch(withBuilding, emptyHomeRailway(), [...rectangleRing(3, 2, 5, 4), tile(3, 2)], settings);
    expect(around.refusals.map((refusal) => refusal.reason)).toEqual(['wallsInBuilding']);
    const pastThreeSides = planStretch(withBuilding, emptyHomeRailway(), [tile(4, 2), tile(5, 2), tile(5, 3), tile(5, 4), tile(4, 4)], settings);
    expect(pastThreeSides.refusals).toEqual([]);
  });

  it('refuses a climb of two levels between tiles', () => {
    const steep = groundFromRows(['~~~~~~~~~~', '~00000000~', '~00002000~', '~00000000~', '~~~~~~~~~~']);
    const plan = planStretch(steep, emptyHomeRailway(), [tile(3, 2), tile(4, 2), tile(5, 2)], settings);
    expect(plan.refusals.some((refusal) => refusal.reason === 'tooSteep')).toBe(true);
  });

  it('bridges the channel where the finger crosses it', () => {
    const route = routeStretch(ground, emptyHomeRailway(), { from: tile(2, 3), to: tile(12, 3), through: [tile(5, 3)] }, settings);
    expect(route.plan.isBuildable).toBe(true);
    expect(route.plan.bridges.length).toBe(1);
  });
});
