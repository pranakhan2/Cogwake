// The routers for the live game: the whole circuit the game works out for
// drawn track (or the plan of one drawn out in full), and the route for a
// drawn road, on the ground as it is now
// (works under way counted as finished, so the player may draw on from them;
// see plannedWorld) and paid for from the island's storage. The interface
// calls these while the player drags, shows the route and its stop reason,
// and hands the route back unchanged to previewCircuit / previewRoad and the
// layCircuit / layRoad commands.

import type { GameData, ResourceAmounts } from '../../game-data';
import { islandStorageTotals } from '../economy/islandStorage';
import type { GameState } from '../GameState';
import { planCircuit, routeCircuit, type CircuitPlan, type CircuitRoute } from '../loopRailway';
import type { TileCoordinate } from '../world/worldState';
import { routeRoad, type RoadRoute } from '../roads/roadRouting';
import type { LayCircuitCommand } from '../commands/commandTypes';
import type { RouteRequest } from '../routing/routeTypes';
import { plannedWorldOf } from './plannedWorld';
import { islandOfDrag, railwayToPlanOn } from './worksPreviews';

export function routeCircuitFor(state: GameState, data: GameData, request: RouteRequest): CircuitRoute {
  const world = plannedWorldOf(state, data);
  const railway = railwayToPlanOn(state, islandOfDrag(state, [request.from, ...(request.through ?? []), request.to]));
  return routeCircuit(world.trackGround, railway, request, data.railway, { availableResources: storageFor(state, data, request) });
}

/**
 * A circuit drawn out in full (the goal card's suggestions): the island's
 * first loop where it has no track yet, otherwise a side loop from track to
 * track. Every tile counts as drawn by the player, none as found by the game.
 */
export function planDrawnCircuit(state: GameState, data: GameData, drawnTiles: readonly TileCoordinate[]): CircuitPlan {
  const islandId = islandOfDrag(state, drawnTiles);
  const railway = railwayToPlanOn(state, islandId);
  const hasTrack = Object.keys(railway.track).length > 0 || Object.keys(railway.unfinishedCircuits).length > 0;
  const input = { kind: hasTrack ? 'sideLoop' : 'firstLoop', routeTiles: drawnTiles, returnLegTileKeys: new Set<string>() } as const;
  const availableResources = islandId === null ? {} : islandStorageTotals(state, data, islandId);
  return planCircuit(plannedWorldOf(state, data).trackGround, railway, input, data.railway, { availableResources });
}

/** The command that lays a circuit exactly as planned, way back included. */
export function layCircuitCommandFor(plan: CircuitPlan): LayCircuitCommand {
  return {
    kind: 'layCircuit',
    circuitKind: plan.kind ?? 'sideLoop',
    routeTiles: plan.routeTiles,
    returnLegTiles: plan.pieces.filter((piece) => piece.isReturnLeg).map((piece) => piece.tile),
  };
}

export function routeRoadFor(state: GameState, data: GameData, request: RouteRequest): RoadRoute {
  const world = plannedWorldOf(state, data);
  return routeRoad(world.roadGround, world.roads, request, data.roads, { availableResources: storageFor(state, data, request) });
}

function storageFor(state: GameState, data: GameData, request: RouteRequest): ResourceAmounts {
  const islandId = islandOfDrag(state, [request.from, ...(request.through ?? []), request.to]);
  return islandId === null ? {} : islandStorageTotals(state, data, islandId);
}
