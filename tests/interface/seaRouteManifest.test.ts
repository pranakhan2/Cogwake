// A sea route's manifests as the player sees them: directions named by the
// islands they sail between, and goods switched on both ways, which the
// ship would unload and carry straight back. The goal card offers the fix.

import { describe, expect, it } from 'vitest';
import { skippedUntilInterfacePort } from '../helpers/skipReasons';
import { gameData } from '../../src/game-data';
import { adviceToShipIn } from '../../src/interface/guidance/shippingAdvice';
import {
  directionIslandNames,
  directionToKeep,
  goodsGoingBothWays,
  manifestWithout,
} from '../../src/interface/queries/seaRouteManifest';
import type { GameState, SeaRoute } from '../../src/simulation/GameState';
import { build, createSmallWorld, ironIslandId } from '../helpers/smallWorld';

/** A home harbour and an iron harbour either side of the strait, with a route between them. */
function routeAcrossTheStrait(outbound: SeaRoute['manifests']['outbound'], back: SeaRoute['manifests']['return']): { state: GameState; route: SeaRoute } {
  const state = createSmallWorld({ oceanColumn: 20 });
  const home = build(state, 'harbour', 19, 4);
  const iron = build(state, 'harbour', 21, 4);
  const route: SeaRoute = {
    id: 'route-1',
    originHarbourId: home.id,
    destinationHarbourId: iron.id,
    waterPath: [{ column: 20, row: 4 }],
    manifests: { outbound: [...outbound], return: [...back] },
    ship: {
      distanceAlongPathTiles: 0,
      travelDirection: 'outbound',
      dockedAt: null,
      cargo: {},
      position: { column: 20, row: 4 },
      previousPosition: { column: 20, row: 4 },
    },
  };
  state.seaRoutes[route.id] = route;
  return { state, route };
}

describe.skip(skippedUntilInterfacePort('sea route manifests'), () => {
  it('each direction is named by the island it sails from and the one it sails to', () => {
    const { state, route } = routeAcrossTheStrait([], []);
    expect(directionIslandNames(state, route, 'outbound')).toEqual({ from: 'Home island', to: 'Iron island' });
    expect(directionIslandNames(state, route, 'return')).toEqual({ from: 'Iron island', to: 'Home island' });
  });

  it('goods switched on in both directions are going both ways', () => {
    const { route } = routeAcrossTheStrait(['wood', 'food'], ['wood', 'ironOre']);
    expect(goodsGoingBothWays(gameData, route)).toEqual(['wood']);
    expect(manifestWithout(route, 'return', 'wood')).toEqual(['ironOre']);
  });

  it('goods going both ways are best kept on the way out of the island that holds more of them', () => {
    const { state, route } = routeAcrossTheStrait(['ironOre'], ['ironOre']);
    expect(directionToKeep(state, gameData, route, 'ironOre')).toBe('outbound');
    const ironHarbour = state.buildings[route.destinationHarbourId];
    if (ironHarbour !== undefined) {
      ironHarbour.storage = { ironOre: 10 };
    }
    expect(directionToKeep(state, gameData, route, 'ironOre')).toBe('return');
  });

  it('the goal card points out goods going both ways and offers to take them off the way back', () => {
    const { state, route } = routeAcrossTheStrait(['wood'], ['wood']);
    const words = { toLoad: 'load it', onItsWay: 'on its way' };
    const advice = adviceToShipIn(state, gameData, ironIslandId, 'wood', words);
    expect(advice.id).toBe('goodsGoingBothWays');
    expect(advice.tone).toBe('problem');
    expect(advice.action).toEqual({ kind: 'loadShip', seaRouteId: route.id, direction: 'return', resources: [] });
  });
});
