// Ship system: sails each sea route's ship along its water path at steamship
// speed, docking at each end for dockDurationSeconds. On docking it unloads
// its hold into the harbour (adding to statistics.resourcesDeliveredToStorehouses)
// and turns round, so while docked travelDirection is the way it will leave.
// On departure it loads the goods named in that direction's manifest (see
// shipCargo). It sets sail on the next tick. Updates ship.position every tick.

import type { GameData } from '../../game-data';
import type { GameState } from '../GameState';
import { secondsPerTick } from '../SimulationSystem';
import { pathLengthTiles } from './gentlestPathSearch';
import { loadShipFrom, unloadShipInto } from './shipCargo';
import { placementAlongPath } from './shipPlacement';
import type { SeaRoute } from './seaRouteState';

/** Absorbs floating-point error when counting down the seconds of a stay in harbour. */
const timeRoundingTolerance = 1e-9;

export function advanceShips(state: GameState, data: GameData): void {
  for (const seaRoute of Object.values(state.seaRoutes)) {
    advanceShip(state, data, seaRoute);
    seaRoute.ship.position = placementAlongPath(seaRoute.waterPath, seaRoute.ship.distanceAlongPathTiles).position;
  }
}

function advanceShip(state: GameState, data: GameData, seaRoute: SeaRoute): void {
  const ship = seaRoute.ship;
  if (ship.dockedAt === null) {
    sail(state, data, seaRoute);
    return;
  }
  ship.dockedAt.secondsUntilDeparture -= secondsPerTick(data);
  if (ship.dockedAt.secondsUntilDeparture <= timeRoundingTolerance) {
    const harbour = state.buildings[ship.dockedAt.harbourId];
    if (harbour !== undefined) {
      loadShipFrom(data, ship, harbour, seaRoute.manifests[ship.travelDirection]);
    }
    ship.dockedAt = null;
  }
}

function sail(state: GameState, data: GameData, seaRoute: SeaRoute): void {
  const ship = seaRoute.ship;
  const pathLength = pathLengthTiles(seaRoute.waterPath);
  const stepTiles = data.vehicles.steamship.speedTilesPerSecond * secondsPerTick(data);
  const isOutbound = ship.travelDirection === 'outbound';
  const destinationDistance = isOutbound ? pathLength : 0;
  if (stepTiles < Math.abs(destinationDistance - ship.distanceAlongPathTiles)) {
    ship.distanceAlongPathTiles += isOutbound ? stepTiles : -stepTiles;
    return;
  }
  ship.distanceAlongPathTiles = destinationDistance;
  const harbourId = isOutbound ? seaRoute.destinationHarbourId : seaRoute.originHarbourId;
  ship.travelDirection = isOutbound ? 'return' : 'outbound';
  ship.dockedAt = { harbourId, secondsUntilDeparture: data.vehicles.steamship.dockDurationSeconds };
  const harbour = state.buildings[harbourId];
  if (harbour !== undefined) {
    unloadShipInto(state, data, ship, harbour);
  }
}
