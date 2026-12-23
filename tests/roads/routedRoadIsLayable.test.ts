// Every road the road router offers is one layRoad lays as it stands: drawn
// roads on the home island of twenty generated worlds, with some loops of
// track laid first for them to cross, each road laid in turn so later ones join the
// earlier (docs/GAME_DESIGN.md section 8, "Drawing track and roads").

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { roadSettings } from '../../src/game-data/roads';
import { finishStretchStep, layStretch } from '../../src/simulation/loopRailway/stretchWorks';
import { routeStretch } from '../../src/simulation/loopRailway/stretchRouting';
import { createEmptyLoopRailway } from '../../src/simulation/loopRailway/loopRailwayState';
import { layRoad } from '../../src/simulation/roads/layRoad';
import { routeRoad } from '../../src/simulation/roads/roadRouting';
import { roadGroundOf, trackGroundOf } from '../../src/simulation/works/worksGround';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { seedsForThisRun } from '../helpers/generatedWorlds';
import { landTilesOf, routeRequestsOn } from '../helpers/routeRequests';
import { idIssuer } from './roadTestGround';

const seeds = seedsForThisRun(Array.from({ length: 20 }, (_, index) => index + 1));
const trackRoutesFirst = 4;
const roadsPerWorld = 12;

describe('routed roads on generated worlds', () => {
  for (const seed of seeds) {
    it(`are laid unchanged on seed ${seed}`, () => {
      const state = createNewGame(seed);
      const land = landTilesOf(state, islandIdFor('home'));
      const railways = structuredClone(state.railways);
      const trackGround = trackGroundOf(state);
      const homeRailway = (railways[islandIdFor('home')] ??= createEmptyLoopRailway(islandIdFor('home')));
      const issueId = idIssuer();
      for (const request of routeRequestsOn(land, seed + 100, trackRoutesFirst)) {
        const route = routeStretch(trackGround, homeRailway, request, gameData.railway);
        if (!route.plan.isBuildable) {
          continue;
        }
        const laid = layStretch(trackGround, homeRailway, route.plan.lineTiles, gameData.railway, issueId);
        if (laid.laid) {
          finishStretchStep(homeRailway, laid.stretch.id, laid.stretch.tiles, gameData.railway, issueId, 0);
        }
      }
      const ground = { ...roadGroundOf(state), railways };
      const roads = structuredClone(state.roads);
      let laidCount = 0;
      for (const request of routeRequestsOn(land, seed, roadsPerWorld)) {
        const route = routeRoad(ground, roads, request, roadSettings);
        if (!route.plan.isBuildable) {
          continue;
        }
        const result = layRoad(ground, roads, route.plan.routeTiles, roadSettings);
        expect(result.laid, JSON.stringify({ request, refusals: result.plan.refusals })).toBe(true);
        expect(result.plan.routeTiles).toEqual(route.plan.routeTiles);
        laidCount += 1;
      }
      expect(laidCount).toBeGreaterThan(0);
    });
  }
});
