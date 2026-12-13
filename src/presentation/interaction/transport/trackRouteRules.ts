// Drawing track: the game's router works out the whole circuit (on the world
// as it will be once open works finish, paid for from the island's storage):
// on an island with no track, a first loop out from the finger's start and
// back round to it; elsewhere a side loop that leaves the track near the
// start and rejoins it, the way back found by the game. The whole circuit is
// shown as a ghost lying at the rail levels the track would have, bridge
// piers and all, with chevrons up every slope and a marker where it stops
// short, and the tag names where it leaves and rejoins the track.

import type { TileCoordinate } from '../../../simulation';
import type { CircuitPlan, CircuitStop } from '../../../simulation/loopRailway';
import { heightLevelAt } from '../../../simulation/terrain';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import type { TransportWorld } from '../../transportWorld';
import { PlanMarkers } from './planMarkers';
import { levelChangesAlong } from './levelChanges';
import type { AnyRouteStop, OfferedRoute, RouteRules } from './routeRules';
import { TrackGhost } from './TrackGhost';
import type { TransportToolContext } from './transportToolContext';
import type { RouteNote } from './transportTools';

export function trackRouteRules(context: TransportToolContext): RouteRules<CircuitPlan, CircuitStop> {
  const ghost = new TrackGhost(context.markerParent, context.groundHeightAt);
  const markers = new PlanMarkers(context.markerParent, context.groundHeightAt);
  const world = () => context.transport.world();
  return {
    tool: 'drawTrack',
    route: (request) => {
      const routed = context.transport.planner.routeCircuit(request);
      return offered(routed.plan, routed.stop);
    },
    planDrawn: (drawnTiles) => offered(context.transport.planner.planCircuit(drawnTiles), null),
    // Any track is a place to start a side loop, so nothing in particular is ringed.
    startingPoints: () => [],
    previewOf: (fields, route) => ({ tool: 'drawTrack', ...fields, plan: route?.plan ?? null, stop: route?.stop ?? null, notes: route?.notes ?? [] }),
    show: (route) => {
      const levelOutsideRoute = levelOutsideRouteIn(world());
      const drawingRoute = circuitDrawingRoute(route.plan);
      ghost.show({ routeTiles: drawingRoute, newTiles: route.plan.pieces, levelOutsideRoute });
      markers.show(levelChangesAlong(drawingRoute, route.plan.pieces, levelOutsideRoute), stopMarkerTile(route.stop));
    },
    clear: () => {
      ghost.clear();
      markers.clear();
    },
    lay: (route) => context.transport.commands.layCircuit(route.plan),
    dispose: () => {
      ghost.dispose();
      markers.dispose();
    },
  };
}

function offered(plan: CircuitPlan, stop: CircuitStop | null): OfferedRoute<CircuitPlan, CircuitStop> {
  return { plan, routeTiles: plan.routeTiles, stop, notes: trackNotesOf(plan), lengthTiles: plan.pieces.length, isBuildable: plan.isBuildable };
}

/**
 * The circuit's route as drawn: a side loop from the track it leaves to the
 * track it rejoins; a first loop once round and back onto its first tile,
 * so every tile is joined to the tiles on both sides.
 */
function circuitDrawingRoute(plan: CircuitPlan): readonly TileCoordinate[] {
  const first = plan.routeTiles[0];
  const last = plan.routeTiles[plan.routeTiles.length - 1];
  if (plan.kind !== 'firstLoop' || first === undefined || last === undefined) {
    return plan.routeTiles;
  }
  return [last, ...plan.routeTiles, first];
}

/** Where the cause of a stop lies (the far bank of wide water, say), else the tile the route was aiming for. */
export function stopMarkerTile(stop: AnyRouteStop | null): TileCoordinate | null {
  return stop === null ? null : (stop.causeTile ?? stop.tile);
}

/** Where the circuit leaves and rejoins the track (or closes the first loop), crosses a road and bridges water. */
function trackNotesOf(plan: CircuitPlan): RouteNote[] {
  if (!plan.isBuildable) {
    return [];
  }
  const notes: RouteNote[] = [];
  if (plan.leavesFrom !== null) {
    notes.push({ kind: 'leavesTrack', tile: plan.leavesFrom });
  }
  if (plan.rejoinsAt !== null) {
    notes.push({ kind: 'rejoinsTrack', tile: plan.rejoinsAt });
  }
  const firstTile = plan.routeTiles[0];
  if (plan.kind === 'firstLoop' && firstTile !== undefined) {
    notes.push({ kind: 'closesLoop', tile: firstTile });
  }
  for (const piece of plan.pieces) {
    if (piece.hasLevelCrossing) {
      notes.push({ kind: 'levelCrossing', tile: piece.tile });
    }
  }
  for (const bridge of plan.bridges) {
    notes.push({ kind: 'bridge', tile: middleOf(bridge.fromBank, bridge.toBank) });
  }
  return notes;
}

export function middleOf(from: TileCoordinate, to: TileCoordinate): TileCoordinate {
  return { column: Math.round((from.column + to.column) / 2), row: Math.round((from.row + to.row) / 2) };
}

/** Rail level of track in service or being built where the route joins it, or the lie of the land. */
export function levelOutsideRouteIn(world: TransportWorld): (tile: TileCoordinate) => number {
  const laidLevelByKey = new Map<string, number>();
  for (const railway of Object.values(world.railways)) {
    for (const trackTile of Object.values(railway.track)) {
      laidLevelByKey.set(tileKeyOf(trackTile.tile), trackTile.railLevel);
    }
  }
  for (const works of world.trackWorks) {
    for (const trackTile of works.newTiles) {
      laidLevelByKey.set(tileKeyOf(trackTile.tile), trackTile.railLevel);
    }
  }
  return (tile) => laidLevelByKey.get(tileKeyOf(tile)) ?? heightLevelAt(world.heights, tile);
}
