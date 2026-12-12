// The answer when no circuit at all can be offered: the tiles the router
// got as far as, nothing to build, and the one reason why.

import type { TileCoordinate } from '../world/worldState';
import type { CircuitKind, CircuitRoute, CircuitStop } from './circuitPlan';

export function refusedRoute(kind: CircuitKind, routeTiles: readonly TileCoordinate[], stop: CircuitStop): CircuitRoute {
  return {
    plan: {
      islandId: null,
      kind,
      routeTiles,
      pieces: [],
      leavesFrom: null,
      rejoinsAt: null,
      lengthTiles: 0,
      cost: {},
      steepestClimbLevels: 0,
      slopeCount: 0,
      bridges: [],
      secondsRound: null,
      refusals: [{ reason: 'notACircuit', tile: stop.tile }],
      isBuildable: false,
    },
    reachesTarget: false,
    stop,
    shortfall: null,
    affordableAlternative: null,
  };
}
