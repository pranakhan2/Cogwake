// The createSeaRoute command: the player dragged from one harbour to another,
// or from one airship dock to another.
//
// Rules: both ends must berth the same kind of vessel, on different islands, not already linked
// by a route (in either direction), and both complete, not construction
// sites. The water path runs over ocean tiles in
// edge steps along the gentlest path (see gentlestPathSearch), from an ocean
// tile beside the origin harbour to one beside the destination harbour; an
// airship flies straight from dock to dock. A vessel that costs something is
// built from the stores of the origin's island, and removing the route gives
// it all back (see removeSeaRoute). The
// new route's ship is docked at the origin, about to sail outbound, with
// empty manifests and an empty hold.

import type { GameData, VesselDefinition } from '../../game-data';
import { isUnderConstruction } from '../economy/constructionSites';
import { islandStorageTotals, takeFromIslandStorage } from '../economy/islandStorage';
import { covers, shortfallBetween } from '../economy/resourceAmounts';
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
import { straightAirPath } from './airPath';
import { findGentlestPath } from './gentlestPathSearch';
import { seaRoutesUsingHarbour } from './seaRouteQueries';
import type { SeaRoute, Ship } from './seaRouteState';
import { berthOf } from './vessels';

export function createSeaRoute(state: GameState, data: GameData, command: CreateSeaRouteCommand): CommandResult {
  const refusal = findSeaRouteRefusal(state, data, command);
  if (refusal !== null) {
    return refusedWith(refusal);
  }
  const origin = state.buildings[command.originHarbourId];
  const destination = state.buildings[command.destinationHarbourId];
  const vesselKind = berthOf(data, origin);
  if (origin === undefined || destination === undefined || vesselKind === null) {
    return refusedWith({ reason: 'notAHarbour' });
  }
  const vessel = data.vehicles[vesselKind];
  const waterPath = vessel.travelsBy === 'air' ? straightAirPath(origin.tile, destination.tile) : findWaterPath(state, origin.tile, destination.tile);
  if (waterPath === null) {
    return refusedWith({ reason: 'noSeaPath' });
  }
  const stored = islandStorageTotals(state, data, origin.islandId);
  if (!covers(stored, vessel.cost)) {
    return refusedWith({ reason: 'cannotAfford', missingResources: shortfallBetween(stored, vessel.cost) });
  }
  takeFromIslandStorage(state, data, origin.islandId, vessel.cost);
  const seaRoute: SeaRoute = {
    id: issueEntityId(state, 'seaRoute'),
    originHarbourId: command.originHarbourId,
    destinationHarbourId: command.destinationHarbourId,
    waterPath,
    manifests: { outbound: [], return: [] },
    ship: createShipDockedAtOrigin(vessel, command.originHarbourId, waterPath),
  };
  state.seaRoutes[seaRoute.id] = seaRoute;
  return succeeded(seaRoute.id);
}

function findSeaRouteRefusal(state: GameState, data: GameData, command: CreateSeaRouteCommand): Refusal | null {
  const origin = state.buildings[command.originHarbourId];
  const destination = state.buildings[command.destinationHarbourId];
  if (origin === undefined || destination === undefined || berthOf(data, origin) === null || berthOf(data, origin) !== berthOf(data, destination)) {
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

function findWaterPath(state: GameState, originTile: TileCoordinate, destinationTile: TileCoordinate): TileCoordinate[] | null {
  const mooringsAtDestination = oceanTilesBeside(state, destinationTile);
  return findGentlestPath({
    map: state.map,
    startTiles: oceanTilesBeside(state, originTile),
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

function createShipDockedAtOrigin(vessel: VesselDefinition, originHarbourId: string, waterPath: readonly TileCoordinate[]): Ship {
  const mooring = waterPath[0] ?? { column: 0, row: 0 };
  const position = { column: mooring.column, row: mooring.row };
  return {
    distanceAlongPathTiles: 0,
    travelDirection: 'outbound',
    dockedAt: { harbourId: originHarbourId, secondsUntilDeparture: vessel.dockDurationSeconds },
    cargo: {},
    position,
    previousPosition: position,
  };
}
