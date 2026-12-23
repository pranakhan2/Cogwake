// The loop rule holds after every change: on the home island of twenty
// generated worlds, random drags lay track (a first loop drawn out and back
// round, then side loops out through random points and back onto the
// track, and stretches left open) and random stretches are taken up (what
// is left dormant waking again where it can), and after each the network
// in service has no dead ends, only legal pieces, and every tile reaches
// every other.

import { describe, expect, it } from 'vitest';
import { routeStretch } from '../../src/simulation/loopRailway/stretchRouting';
import { wakeReadyTrack } from '../../src/simulation/loopRailway/waking';
import { createEmptyLoopRailway } from '../../src/simulation/loopRailway/loopRailwayState';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { removeTrackStretch } from '../../src/simulation/loopRailway/trackRemoval';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { islandIdFor } from '../../src/simulation/world/generateWorld';
import { trackGroundOf } from '../../src/simulation/works/worksGround';
import { seedsForThisRun } from '../helpers/generatedWorlds';
import { landTilesOf, routeRequestsOn } from '../helpers/routeRequests';
import { drawFirstLoopThrough, drawSideLoopThrough, idIssuer, layFinishedStretch, seededRandom, settings, tilesHeldTwice } from './loopTestGround';

const seeds = seedsForThisRun(Array.from({ length: 20 }, (_, index) => index + 1));
const changesPerWorld = 14;

describe('the network on generated worlds', () => {
  for (const seed of seeds) {
    it(`keeps every piece on a circuit through random changes on seed ${seed}`, () => {
      const state = createNewGame(seed);
      const ground = trackGroundOf(state);
      const homeId = islandIdFor('home');
      const railway = createEmptyLoopRailway(homeId);
      const issueId = idIssuer();
      const random = seededRandom(seed);
      const requests = routeRequestsOn(landTilesOf(state, homeId), seed, changesPerWorld * 3);
      let laid = 0;
      let removed = 0;
      for (const request of requests) {
        const trackTiles = Object.values(railway.track);
        const choice = random();
        if (trackTiles.length === 0) {
          laid += drawFirstLoopThrough(ground, railway, request.from, [request.to, ...(request.through ?? [])], issueId) ? 1 : 0;
        } else if (choice < 0.25) {
          const picked = trackTiles[Math.floor(random() * trackTiles.length)];
          if (picked !== undefined && removeTrackStretch(railway, picked.tile, settings) !== null) {
            wakeReadyTrack(railway, settings, issueId, 0);
            removed += 1;
          }
        } else if (choice < 0.4) {
          const route = routeStretch(ground, railway, request, settings);
          if (route.plan.isBuildable) {
            layFinishedStretch(ground, railway, route.plan.lineTiles, issueId);
            laid += 1;
          }
        } else {
          const from = trackTiles[Math.floor(random() * trackTiles.length)]?.tile ?? request.from;
          laid += drawSideLoopThrough(ground, railway, from, request.to, issueId) ? 1 : 0;
        }
        expect(findNetworkProblems(railway), JSON.stringify(request)).toEqual([]);
        expect(tilesHeldTwice(railway)).toEqual([]);
        if (laid + removed >= changesPerWorld) {
          break;
        }
      }
      expect(laid).toBeGreaterThan(1);
    });
  }
});
