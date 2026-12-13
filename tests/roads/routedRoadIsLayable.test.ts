// Every road the road router offers is one layRoad lays as it stands: drawn
// roads on the home island of twenty generated worlds, with some loops of
// track laid first for them to cross, each road laid in turn so later ones join the
// earlier (docs/GAME_DESIGN.md section 8, "Drawing track and roads").

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { roadSettings } from '../../src/game-data/roads';
import { finishCircuitStep, inputOfPlan, layCircuit } from '../../src/simulation/loopRailway/circuitWorks';
import { routeCircuit } from '../../src/simulation/loopRailway/circuitRouting';
import { createEmptyLoopRailway } from '../../src/simulation/loopRailway/loopRailwayState';
import { layRoad } from '../../src/simulation/roads/layRoad';
import { routeRoad } from '../../src/simulation/roads/roadRouting';
import { roadGroundOf, trackGroundOf } from '../../src/simulation/works/worksGround';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { landTilesOf, routeRequestsOn } from '../helpers/routeRequests';
import { idIssuer } from './roadTestGround';

const trackRoutesFirst = 4;
const roadsPerWorld = 12;

describe('routed roads on generated worlds', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    it(`are laid unchanged on seed ${seed}`, () => {
      const state = createNewGame(seed);
      const land = landTilesOf(state, islandIdFor('home'));
      const railways = structuredClone(state.railways);
      const trackGround = trackGroundOf(state);
      const homeRailway = (railways[islandIdFor('home')] ??= createEmptyLoopRailway(islandIdFor('home')));
      const issueId = idIssuer();
      for (const request of routeRequestsOn(land, seed + 100, trackRoutesFirst)) {
        const route = routeCircuit(trackGround, homeRailway, request, gameData.railway);
        if (!route.plan.isBuildable) {
          continue;
        }
        const laid = layCircuit(trackGround, homeRailway, inputOfPlan(route.plan), gameData.railway, issueId);
        for (let step = 0; laid.laid && step < laid.circuit.stepCount; step += 1) {
          finishCircuitStep(homeRailway, laid.circuit.id, gameData.railway, issueId, 0);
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
