// A line of track can cost more than the stores hold when full, and waiting
// would never pay for it. The tag beside the finger says so, the drag still
// lays what the stores pay for, and the goal card asks for a stretch at a
// time rather than for saving up.

import { describe, expect, it } from 'vitest';
import { gameData, type GameData } from '../../src/game-data';
import { adviceToDrawTrack } from '../../src/interface/guidance/railwaySteps';
import { planFiguresOf } from '../../src/interface/queries/drawingPlan';
import type { TrackRoutePreview } from '../../src/presentation';
import { routeStretchFor, type GameState, type RouteRequest } from '../../src/simulation';
import { build, createSmallWorld } from '../helpers/smallWorld';

/** Depots that hold 40 of each good: enough for 20 tiles of track at 2 wood each. */
const smallStores: GameData = { ...gameData, buildings: { ...gameData.buildings, depot: { ...gameData.buildings.depot, storageCapacityPerResource: 40 } } };
/** Round a rectangle, about 50 tiles. */
const longLoop: RouteRequest = { from: { column: 5, row: 6 }, through: [{ column: 22, row: 6 }, { column: 22, row: 14 }, { column: 5, row: 14 }], to: { column: 5, row: 7 } };

function worldWithWood(wood: number): GameState {
  const state = createSmallWorld();
  build(state, 'depot', 2, 2, { wood });
  build(state, 'lumberCamp', 30, 3);
  return state;
}

function warningOf(state: GameState, data: GameData, request: RouteRequest) {
  const { plan, stop } = routeStretchFor(state, data, request);
  const preview: TrackRoutePreview = { tool: 'drawTrack', stage: 'dragging', start: request.from, finger: request.to, plan, stop, notes: [], willBuild: plan.isBuildable };
  return { plan, warning: planFiguresOf(state, data, preview).warning };
}

function cardFor(wood: number) {
  const state = worldWithWood(wood);
  const { plan } = routeStretchFor(state, smallStores, longLoop, false);
  return adviceToDrawTrack(state, smallStores, 'layFirstLoop', 'Draw a loop.', plan, { column: 22, row: 14 });
}

describe('a line that costs more than full stores hold', () => {
  it('is cut back to what the stores pay for, and the tag says to lay it in stretches', () => {
    const { plan, warning } = warningOf(worldWithWood(40), smallStores, longLoop);
    expect(plan.isBuildable).toBe(true);
    expect(plan.lengthTiles).toBe(20);
    expect(warning).toContain('your stores hold 40 of each at most');
    expect(warning).toContain('a stretch at a time');
  });

  it('gets the shorter words when the stores are only short for now', () => {
    const { plan, warning } = warningOf(worldWithWood(40), gameData, longLoop);
    expect(plan.isBuildable).toBe(true);
    expect(warning).toBe('The stores pay for this much.');
  });

  it('is asked for by the goal card once there is wood for a fair stretch, not saved up for without end', () => {
    expect(cardFor(20)?.action).toMatchObject({ kind: 'drawTrack' });
    expect(cardFor(20)?.text).toContain('a stretch at a time');
    expect(cardFor(19)?.action?.kind).not.toBe('drawTrack');
  });
});
