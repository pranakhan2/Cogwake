// Rules from docs/GAME_DESIGN.md section 8, "Laying track" and "One railway per
// island": planning a drawn stretch, its figures, and why it may be refused.

import { describe, expect, it } from 'vitest';
import type { Railway } from '../../src/simulation/railway/railwayState';
import { trackPiecesOf } from '../../src/simulation/railway/trackPieces';
import { planTrack } from '../../src/simulation/railway/trackPlanning';
import { placeStation } from '../../src/simulation/railway/stations';
import { at, flatGround, groundFromRows, homeIslandId, idIssuer, lay, path, rectangleLoop, settings } from './railwayTestGround';

/** Track cost from the settings, so the tests follow the balance: plain tiles and bridge tiles. */
function trackCost(plainTiles: number, bridgeTiles = 0, share = 1): Record<string, number> {
  const cost: Record<string, number> = {};
  for (const [amounts, tiles] of [[settings.trackCostPerTile, plainTiles], [settings.bridgeCostPerTile, bridgeTiles]] as const) {
    for (const [resource, amount] of Object.entries(amounts)) {
      cost[resource] = (cost[resource] ?? 0) + (amount ?? 0) * tiles * share;
    }
  }
  return Object.fromEntries(Object.entries(cost).map(([resource, amount]) => [resource, Math.floor(amount)]).filter(([, amount]) => amount !== 0));
}

const noRailways: Record<string, Railway> = {};

describe('the player draws the route: track goes exactly where it is drawn', () => {
  it('follows the drag from tile to tile through edge neighbours', () => {
    const ground = flatGround(10, 6);
    const plan = planTrack(ground, noRailways, path([1, 1], [5, 1], [5, 4]), settings);
    expect(plan.isBuildable).toBe(true);
    expect(plan.routeTiles).toEqual(path([1, 1], [5, 1], [5, 4]));
    expect(plan.kind).toBe('firstTrack');
  });

  it('fills tiles skipped by a quick drag along the straight line the pointer went', () => {
    const ground = flatGround(12, 6);
    const plan = planTrack(ground, noRailways, [at(1, 1), at(5, 1), at(5, 4)], settings);
    expect(plan.routeTiles).toEqual(path([1, 1], [5, 1], [5, 4]));
  });

  it('joins a skipped diagonal by carrying on the way the drag was heading', () => {
    const ground = flatGround(12, 6);
    const plan = planTrack(ground, noRailways, [at(1, 1), at(2, 1), at(3, 2)], settings);
    expect(plan.routeTiles).toEqual([at(1, 1), at(2, 1), at(3, 1), at(3, 2)]);
  });

  it('removes a short doubled-back wiggle without sending track anywhere the player did not go', () => {
    const ground = flatGround(12, 6);
    const wiggly = [at(1, 1), at(2, 1), at(3, 1), at(3, 2), at(3, 1), at(4, 1), at(5, 1)];
    const plan = planTrack(ground, noRailways, wiggly, settings);
    expect(plan.routeTiles).toEqual(path([1, 1], [5, 1]));
    expect(plan.routeTiles.every((tile) => wiggly.some((drawn) => drawn.column === tile.column && drawn.row === tile.row))).toBe(true);
  });

  it('refuses a long detour back onto the drag as track crossing itself', () => {
    const ground = flatGround(12, 8);
    const crossing = path([1, 3], [6, 3], [6, 1], [3, 1], [3, 5]);
    const plan = planTrack(ground, noRailways, crossing, settings);
    expect(plan.refusals[0]).toMatchObject({ reason: 'crossesItself', tile: at(3, 3) });
  });
});

describe('the preview shows length, cost, steepest climb, slopes and bridges', () => {
  it('reports the length and cost of the new track', () => {
    const plan = planTrack(flatGround(10, 4), noRailways, path([1, 1], [6, 1]), settings);
    expect(plan.lengthTiles).toBe(6);
    expect(plan.cost).toEqual(trackCost(6));
  });

  it('reports the steepest climb and counts slopes', () => {
    const ground = groundFromRows(['0000000', '0012210', '0000000']);
    const plan = planTrack(ground, noRailways, path([0, 1], [6, 1]), settings);
    expect(plan.steepestClimbLevels).toBe(1);
    expect(plan.slopeCount).toBe(4);
  });

  it('reports bridges and charges much more for track over water', () => {
    const ground = groundFromRows(['000~~000']);
    const plan = planTrack(ground, noRailways, path([0, 0], [7, 0]), settings);
    expect(plan.isBuildable).toBe(true);
    expect(plan.bridges).toEqual([{ fromBank: at(2, 0), toBank: at(5, 0), spanTiles: 2 }]);
    expect(plan.cost).toEqual(trackCost(6, 2));
    expect(plan.newTiles.filter((tile) => tile.isBridge)).toHaveLength(2);
  });

  it('shows the lap time before and after a change, so a reroute can be compared before confirming', () => {
    const ground = flatGround(14, 8);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 1], [10, 1]));
    const plan = planTrack(ground, railways, path([10, 1], [10, 5]), settings);
    expect(plan.lapSecondsBefore).not.toBeNull();
    expect(plan.lapSecondsAfter ?? 0).toBeGreaterThan(plan.lapSecondsBefore ?? Number.POSITIVE_INFINITY);
  });
});

describe('gradient: adjacent track tiles may differ by at most one level', () => {
  it('refuses a step of two levels, naming the tile and the levels', () => {
    const ground = groundFromRows(['00200', '00000']);
    const plan = planTrack(ground, noRailways, path([0, 0], [4, 0]), settings);
    expect(plan.isBuildable).toBe(false);
    expect(plan.refusals[0]).toEqual({ reason: 'tooSteep', tile: at(2, 0), fromLevel: 0, toLevel: 2 });
  });

  it('allows a slope of one level at a time', () => {
    const ground = groundFromRows(['01210']);
    expect(planTrack(ground, noRailways, path([0, 0], [4, 0]), settings).isBuildable).toBe(true);
  });
});

describe('bridges: straight, level, a maximum span', () => {
  it('refuses a bridge longer than the longest span', () => {
    const ground = groundFromRows(['00~~~~~00']);
    const plan = planTrack(ground, noRailways, path([0, 0], [8, 0]), settings);
    expect(plan.refusals[0]).toMatchObject({ reason: 'bridgeTooLong', tile: at(6, 0), spanTiles: 5, longestSpanTiles: 4 });
  });

  it('refuses a bridge that bends over the water', () => {
    const ground = groundFromRows(['00~~~', '~~~~~', '~~~00']);
    const plan = planTrack(ground, noRailways, path([0, 0], [2, 0], [2, 2], [4, 2]), settings);
    expect(plan.refusals[0]).toMatchObject({ reason: 'bridgeNotStraight', tile: at(2, 1) });
  });

  it('refuses a bridge whose banks are at different levels', () => {
    const ground = groundFromRows(['00~~11']);
    const plan = planTrack(ground, noRailways, path([0, 0], [5, 0]), settings);
    expect(plan.refusals[0]).toEqual({ reason: 'bridgeNotLevel', tile: at(4, 0), fromLevel: 0, toLevel: 1 });
  });

  it('refuses a drag that ends out over the water', () => {
    const plan = planTrack(groundFromRows(['000~~~']), noRailways, path([0, 0], [4, 0]), settings);
    expect(plan.refusals[0]).toMatchObject({ reason: 'bridgeHasNoFarBank', tile: at(4, 0) });
  });

  it('refuses a bridge to another island: railways never join two islands', () => {
    const plan = planTrack(groundFromRows(['000~~iii']), noRailways, path([0, 0], [7, 0]), settings);
    expect(plan.refusals[0]).toMatchObject({ reason: 'offTheIsland', tile: at(5, 0) });
  });
});

describe('track cannot pass through buildings, off the island, or across other track', () => {
  it('refuses track through a building', () => {
    const plan = planTrack(groundFromRows(['00B00']), noRailways, path([0, 0], [4, 0]), settings);
    expect(plan.refusals[0]).toEqual({ reason: 'throughBuilding', tile: at(2, 0) });
  });

  it('refuses track beginning out at sea', () => {
    const plan = planTrack(groundFromRows(['~~~~']), noRailways, path([0, 0], [3, 0]), settings);
    expect(plan.refusals[0]).toMatchObject({ reason: 'offTheIsland' });
  });

  it('refuses track onto tiles promised to a building job', () => {
    const ground = { ...flatGround(6, 2), reservedTileKeys: new Set(['3,0']) };
    const plan = planTrack(ground, noRailways, path([0, 0], [5, 0]), settings);
    expect(plan.refusals[0]).toEqual({ reason: 'tileReserved', tile: at(3, 0) });
  });

  it('track never crosses other track except at a junction', () => {
    const ground = flatGround(10, 8);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 3], [8, 3]));
    const plan = planTrack(ground, railways, path([8, 3], [8, 1], [4, 1], [4, 6]), settings);
    expect(plan.refusals[0]).toEqual({ reason: 'crossesTrack', tile: at(4, 3) });
  });

  it('crosses a road only straight and at right angles, as a level crossing', () => {
    const roads = new Map([['2,0', 'straightAlongColumn' as const], ['5,1', 'straightAlongRow' as const]]);
    const ground = { ...flatGround(8, 4), roadAt: (tile: { column: number; row: number }) => roads.get(`${tile.column},${tile.row}`) ?? null };
    const square = planTrack(ground, noRailways, path([0, 0], [4, 0]), settings);
    expect(square.isBuildable).toBe(true);
    expect(square.newTiles.find((tile) => tile.tile.column === 2)?.hasLevelCrossing).toBe(true);
    const along = planTrack(ground, noRailways, path([3, 1], [7, 1]), settings);
    expect(along.refusals[0]).toEqual({ reason: 'roadCrossingNotSquare', tile: at(5, 1) });
  });

  it('refuses a stretch the island cannot afford, saying what is missing', () => {
    const plan = planTrack(flatGround(10, 2), noRailways, path([0, 0], [5, 0]), settings, { availableResources: { wood: 4, stone: 10 } });
    expect(plan.refusals).toEqual([{ reason: 'cannotAfford', missingResources: { wood: 8 } }]);
  });
});

describe('one railway per island', () => {
  it('the first track on an island may be laid anywhere', () => {
    const plan = planTrack(flatGround(10, 10), noRailways, path([6, 6], [6, 9]), settings);
    expect(plan.kind).toBe('firstTrack');
    expect(plan.isBuildable).toBe(true);
  });

  it('after that, new track must connect to the railway', () => {
    const ground = flatGround(12, 8);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 1], [5, 1]));
    const plan = planTrack(ground, railways, path([1, 5], [6, 5]), settings);
    expect(plan.refusals[0]).toEqual({ reason: 'notConnectedToRailway', tile: at(1, 5) });
  });

  it('track may be extended from either end, and a drag towards the railway counts too', () => {
    const ground = flatGround(14, 6);
    const railways: Record<string, Railway> = {};
    const railway = lay(ground, railways, path([4, 2], [8, 2]));
    lay(ground, railways, path([8, 2], [11, 2]));
    lay(ground, railways, path([1, 2], [4, 2]));
    expect(railway.mainLine.tiles.map((tile) => tile.tile)).toEqual(path([1, 2], [11, 2]));
  });

  it('a drag that begins a little way back along the line is trimmed to start at its end', () => {
    const ground = flatGround(14, 6);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 2], [6, 2]));
    const plan = planTrack(ground, railways, path([4, 2], [9, 2]), settings);
    expect(plan.kind).toBe('extendMainLine');
    expect(plan.startsFrom).toEqual(at(6, 2));
    expect(plan.lengthTiles).toBe(3);
  });

  it('branches leave the main line from a straight piece at a junction', () => {
    const ground = flatGround(12, 8);
    const railways: Record<string, Railway> = {};
    const railway = lay(ground, railways, path([1, 2], [9, 2]));
    const plan = planTrack(ground, railways, path([5, 2], [5, 6]), settings);
    expect(plan.kind).toBe('newBranch');
    lay(ground, railways, path([5, 2], [5, 6]));
    const junction = trackPiecesOf(railway).find((piece) => piece.tile.column === 5 && piece.tile.row === 2);
    expect(junction?.shape).toBe('junction');
    expect(Object.values(railway.branches)[0]?.tiles).toHaveLength(4);
  });

  it('a branch may not leave from a curve or a station', () => {
    const ground = flatGround(12, 8);
    const railways: Record<string, Railway> = {};
    const railway = lay(ground, railways, path([1, 1], [6, 1], [6, 6]));
    placeStation(railway, at(3, 1), settings, idIssuer());
    expect(planTrack(ground, railways, path([6, 1], [9, 1]), settings).refusals[0]).toEqual({ reason: 'branchNeedsStraightTrack', tile: at(6, 1) });
    expect(planTrack(ground, railways, path([3, 1], [3, 4]), settings).refusals[0]).toEqual({ reason: 'branchNeedsStraightTrack', tile: at(3, 1) });
  });

  it('branches leave only the main line, but may be extended from their far end', () => {
    const ground = flatGround(12, 10);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 1], [9, 1]));
    lay(ground, railways, path([4, 1], [4, 6]));
    expect(planTrack(ground, railways, path([4, 3], [7, 3]), settings).refusals[0]).toEqual({ reason: 'branchesOnlyFromMainLine', tile: at(4, 3) });
    expect(planTrack(ground, railways, path([4, 6], [8, 6]), settings).kind).toBe('extendBranch');
  });

  it('joining one end of the main line to the other closes it into a loop', () => {
    const ground = flatGround(12, 10);
    const railways: Record<string, Railway> = {};
    const railway = lay(ground, railways, path([2, 2], [8, 2], [8, 7], [2, 7]));
    const plan = planTrack(ground, railways, path([2, 7], [2, 2]), settings);
    expect(plan.kind).toBe('closeLoop');
    lay(ground, railways, path([2, 7], [2, 2]));
    expect(railway.mainLine.isLoop).toBe(true);
    expect(railway.mainLine.tiles).toHaveLength(22);
  });

  it('the first track may be drawn round into a loop straight away', () => {
    const plan = planTrack(flatGround(12, 10), noRailways, rectangleLoop(2, 2, 7, 6), settings);
    expect(plan.kind).toBe('firstLoop');
    expect(plan.isBuildable).toBe(true);
    expect(plan.lengthTiles).toBe(18);
  });

  it('refuses a loop too short to hold a train', () => {
    const plan = planTrack(flatGround(8, 8), noRailways, rectangleLoop(2, 2, 3, 3), settings);
    expect(plan.refusals[0]).toMatchObject({ reason: 'loopTooShort', lengthTiles: 4, shortestTiles: 8 });
  });

  it('a branch may not rejoin the railway: that would make a second loop', () => {
    const ground = flatGround(14, 10);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 1], [11, 1]));
    lay(ground, railways, path([3, 1], [3, 5]));
    const plan = planTrack(ground, railways, path([3, 5], [8, 5], [8, 1]), settings);
    expect(plan.refusals[0]).toEqual({ reason: 'wouldMakeSecondLoop', tile: at(8, 1) });
  });

  it('a loop may not gain a second loop', () => {
    const ground = flatGround(14, 12);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, rectangleLoop(2, 2, 10, 8));
    const plan = planTrack(ground, railways, path([5, 2], [5, 0], [7, 0], [7, 2]), settings);
    expect(plan.refusals[0]).toEqual({ reason: 'wouldMakeSecondLoop', tile: at(7, 2) });
  });

  it('closes the loop only at the other end of the line, not onto its middle', () => {
    const ground = flatGround(14, 10);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([1, 2], [10, 2], [10, 6]));
    const plan = planTrack(ground, railways, path([10, 6], [5, 6], [5, 2]), settings);
    expect(plan.refusals[0]).toEqual({ reason: 'joinsMiddleOfLine', tile: at(5, 2) });
  });

  it('never bends the track under a station when joining onto it', () => {
    const ground = flatGround(12, 8);
    const railways: Record<string, Railway> = {};
    const railway = lay(ground, railways, path([1, 1], [5, 1]));
    placeStation(railway, at(5, 1), settings, idIssuer());
    expect(planTrack(ground, railways, path([5, 1], [5, 4]), settings).refusals[0]).toEqual({ reason: 'stationNeedsStraightTrack', tile: at(5, 1) });
    expect(planTrack(ground, railways, path([5, 1], [8, 1]), settings).isBuildable).toBe(true);
  });

  it('keeps each island to its own railway', () => {
    const ground = groundFromRows(['00000~~iiiii']);
    const railways: Record<string, Railway> = {};
    lay(ground, railways, path([0, 0], [3, 0]));
    const ironPlan = planTrack(ground, railways, path([7, 0], [11, 0]), settings);
    expect(ironPlan.islandId).toBe('island-iron');
    expect(ironPlan.kind).toBe('firstTrack');
    expect(railways[homeIslandId]?.mainLine.tiles).toHaveLength(4);
  });
});
