// Every route the track router offers is one layTrack lays as it stands:
// drawn routes on the home island of twenty generated worlds, each laid in
// turn so later routes extend, branch from and close the railway the
// earlier ones built (docs/GAME_DESIGN.md section 8, "Drawing track and roads").

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { railwaySettings } from '../../src/game-data/railway';
import { previewTrack } from '../../src/simulation/works/worksPreviews';
import { routeTrackFor } from '../../src/simulation/works/routePreviews';
import { layTrack } from '../../src/simulation/railway/layTrack';
import { routeTrack } from '../../src/simulation/railway/trackRouting';
import { trackGroundOf } from '../../src/simulation/works/worksGround';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { landTilesOf, routeRequestsOn } from '../helpers/routeRequests';
import { idIssuer } from './railwayTestGround';

const routesPerWorld = 12;

describe('routed track on generated worlds', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    it(`is laid unchanged on seed ${seed}`, () => {
      const state = createNewGame(seed);
      const ground = trackGroundOf(state);
      const railways = structuredClone(state.railways);
      const issueId = idIssuer();
      let laidCount = 0;
      for (const request of routeRequestsOn(landTilesOf(state, islandIdFor('home')), seed, routesPerWorld)) {
        const route = routeTrack(ground, railways, request, railwaySettings);
        if (!route.plan.isBuildable) {
          continue;
        }
        const result = layTrack(ground, railways, route.plan.routeTiles, railwaySettings, issueId);
        expect(result.laid, JSON.stringify({ request, refusals: result.plan.refusals })).toBe(true);
        expect(result.plan.routeTiles).toEqual(route.plan.routeTiles);
        laidCount += 1;
      }
      expect(laidCount).toBeGreaterThan(0);
    });
  }
});

describe('routing track in the live game', () => {
  it('offers a route the works preview accepts as drawn, paid from island storage', () => {
    const state = createNewGame(1);
    const [from, to] = routeRequestsOn(landTilesOf(state, islandIdFor('home')), 1, 1).map((request) => [request.from, request.to])[0] ?? [];
    if (from === undefined || to === undefined) {
      throw new Error('no land on the home island');
    }
    const route = routeTrackFor(state, gameData, { from, to });
    expect(route.plan.isBuildable).toBe(true);
    const preview = previewTrack(state, gameData, route.plan.routeTiles);
    expect(preview.plan.isBuildable).toBe(true);
    expect(preview.steps.length).toBeGreaterThan(0);
  });
});
