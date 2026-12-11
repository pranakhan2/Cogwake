// The createSeaRoute command: the player dragged from one harbour to another.
//
// Rules: both ends must be harbours, on different islands, not already linked
// by a route (in either direction), and both complete, not construction
// sites. The water path runs over ocean tiles in
// edge steps along the gentlest path (see gentlestPathSearch), from an ocean
// tile beside the origin harbour to one beside the destination harbour. The
// new route's ship is docked at the origin, about to sail outbound, with
// empty manifests and an empty hold.

import type { GameData } from '../../game-data';
import type { Building } from '../economy/buildingState';
import { isUnderConstruction } from '../economy/constructionSites';
import {
  type CommandResult,
  type CreateSeaRouteCommand,
  type Refusal,
  refusedWith,
  succeeded,
} from '../commands/commandTypes';
import { issueEntityId } from '../entityIds';
import type { GameState } from '../GameState';
import { edgeNeighboursOf, isSameTile, tileAt } from '../world/tileMap';
import type { TileCoordinate } from '../world/worldState';
import { findGentlestPath } from './gentlestPathSearch';
import { seaRoutesUsingHarbour } from './transportQueries';
import type { SeaRoute, Ship } from './transportState';

export function createSeaRoute(state: GameState, data: GameData, command: CreateSeaRouteCommand): CommandResult {
  const refusal = findSeaRouteRefusal(state, command);
  if (refusal !== null) {
    return refusedWith(refusal);
  }
  const waterPath = findWaterPath(state, command.originHarbourId, command.destinationHarbourId);
  if (waterPath === null) {
    return refusedWith({ reason: 'noSeaPath' });
  }
  const seaRoute: SeaRoute = {
    id: issueEntityId(state, 'seaRoute'),
    originHarbourId: command.originHarbourId,
    destinationHarbourId: command.destinationHarbourId,
    waterPath,
    manifests: { outbound: [], return: [] },
    ship: createShipDockedAtOrigin(data, command.originHarbourId, waterPath),
  };
  state.seaRoutes[seaRoute.id] = seaRoute;
  return succeeded(seaRoute.id);
}

function findSeaRouteRefusal(state: GameState, command: CreateSeaRouteCommand): Refusal | null {
  const origin = harbourWithId(state, command.originHarbourId);
  const destination = harbourWithId(state, command.destinationHarbourId);
  if (origin === null || destination === null) {
    return { reason: 'notAHarbour' };
  }
  if (origin.islandId === destination.islandId) {
    return { reason: 'harboursOnSameIsland' };
  }
  if (isUnderConstruction(origin) || isUnderConstruction(destination)) {
    return { reason: 'stillUnderConstruction' };
  }
  const alreadyLinked = seaRoutesUsingHarbour(state, origin.id).some(
    (route) => route.originHarbourId === destination.id || route.destinationHarbourId === destination.id,
  );
  if (alreadyLinked) {
    return { reason: 'seaRouteAlreadyExists' };
  }
  return null;
}

function harbourWithId(state: GameState, buildingId: string): Building | null {
  const building = state.buildings[buildingId];
  return building?.kind === 'harbour' ? building : null;
}

function findWaterPath(
  state: GameState,
  originHarbourId: string,
  destinationHarbourId: string,
): TileCoordinate[] | null {
  const origin = state.buildings[originHarbourId];
  const destination = state.buildings[destinationHarbourId];
  if (origin === undefined || destination === undefined) {
    return null;
  }
  const mooringsAtDestination = oceanTilesBeside(state, destination.tile);
  return findGentlestPath({
    map: state.map,
    startTiles: oceanTilesBeside(state, origin.tile),
    isDestination: (tile) => mooringsAtDestination.some((mooring) => isSameTile(mooring, tile)),
    mayEnter: (tile) => isOcean(state, tile),
    mayBendOn: () => true,
  });
}

/** Ocean tiles sharing an edge with the harbour: where a ship can moor. */
function oceanTilesBeside(state: GameState, harbourTile: TileCoordinate): TileCoordinate[] {
  return edgeNeighboursOf(state.map, harbourTile).filter((tile) => isOcean(state, tile));
}

function isOcean(state: GameState, coordinate: TileCoordinate): boolean {
  return tileAt(state.map, coordinate)?.terrain === 'ocean';
}

function createShipDockedAtOrigin(data: GameData, originHarbourId: string, waterPath: readonly TileCoordinate[]): Ship {
  const mooring = waterPath[0] ?? { column: 0, row: 0 };
  const position = { column: mooring.column, row: mooring.row };
  return {
    distanceAlongPathTiles: 0,
    travelDirection: 'outbound',
    dockedAt: { harbourId: originHarbourId, secondsUntilDeparture: data.vehicles.steamship.dockDurationSeconds },
    cargo: {},
    position,
    previousPosition: position,
  };
}
