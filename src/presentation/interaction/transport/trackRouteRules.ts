// Drawing track: the game's router lays the stretch along the finger's own
// trail, tile by tile (on the world as it will be once open works finish,
// paid for from the island's storage), joining it to the track or open end
// it starts from and to whatever it reaches under the finger. It never
// invents a way back: a line only wakes once the player brings it round to
// itself or back onto the railway. The stretch is shown as a ghost lying at
// the rail levels the track would have, bridge piers and all, with chevrons
// up every slope and a marker where it stops short; the tag says whether
// the line will wake. The open ends of dormant lines are ringed as places
// to carry on from, with any points the goal card suggests drawing to.

import type { RouteStop, TileCoordinate } from '../../../simulation';
import { isOpenEnd, type StretchPlan } from '../../../simulation/loopRailway';
import { heightLevelAt } from '../../../simulation/terrain';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import type { TransportWorld } from '../../transportWorld';
import { PlanMarkers } from './planMarkers';
import { levelChangesAlong } from './levelChanges';
import type { AnyRouteStop, OfferedRoute, RouteRules } from './routeRules';
import { TrackGhost } from './TrackGhost';
import type { TransportToolContext } from './transportToolContext';
import type { RouteNote } from './transportTools';

export function trackRouteRules(context: TransportToolContext): RouteRules<StretchPlan> {
  const ghost = new TrackGhost(context.markerParent, context.groundHeightAt);
  const markers = new PlanMarkers(context.markerParent, context.groundHeightAt);
  const world = () => context.transport.world();
  return {
    tool: 'drawTrack',
    route: (request) => {
      const routed = context.transport.planner.routeStretch(request);
      return offered(routed.plan, routed.stop);
    },
    planDrawn: (drawnTiles) => offered(context.transport.planner.planStretch(drawnTiles), null),
    startingPoints: () => [...openEndsIn(world()), ...context.suggestedTrackPoints()],
    previewOf: (fields, route) => ({ tool: 'drawTrack', ...fields, plan: route?.plan ?? null, stop: route?.stop ?? null, notes: route?.notes ?? [] }),
    show: (route) => {
      const levelOutsideRoute = levelOutsideRouteIn(world());
      ghost.show({ routeTiles: route.plan.lineTiles, newTiles: route.plan.newTiles, levelOutsideRoute });
      markers.show(levelChangesAlong(route.plan.lineTiles, route.plan.newTiles, levelOutsideRoute), stopMarkerTile(route.stop));
    },
    clear: () => {
      ghost.clear();
      markers.clear();
    },
    lay: (route) => context.transport.commands.layStretch(route.plan),
    dispose: () => {
      ghost.dispose();
      markers.dispose();
    },
  };
}

function offered(plan: StretchPlan, stop: RouteStop | null): OfferedRoute<StretchPlan> {
  return { plan, routeTiles: plan.lineTiles, stop, notes: trackNotesOf(plan), lengthTiles: plan.newTiles.length, isBuildable: plan.isBuildable };
}

/** The open ends of dormant lines, where a line can be carried on. */
function openEndsIn(world: TransportWorld): TileCoordinate[] {
  return Object.values(world.railways).flatMap((railway) =>
    Object.values(railway.dormantTrack)
      .filter((trackTile) => trackTile.stretchId === null && isOpenEnd(trackTile))
      .map((trackTile) => trackTile.tile),
  );
}

/** Where the cause of a stop lies (the far bank of wide water, say), else the tile the route was aiming for. */
export function stopMarkerTile(stop: AnyRouteStop | null): TileCoordinate | null {
  return stop === null ? null : (stop.causeTile ?? stop.tile);
}

/** Where the stretch leaves and joins track (or comes back round to its own start), crosses a road and bridges water. */
function trackNotesOf(plan: StretchPlan): RouteNote[] {
  if (!plan.isBuildable) {
    return [];
  }
  const notes: RouteNote[] = [];
  const first = plan.lineTiles[0];
  const last = plan.lineTiles[plan.lineTiles.length - 1];
  const closesOnItself = first !== undefined && last !== undefined && plan.lineTiles.length > 1 && tileKeyOf(first) === tileKeyOf(last);
  if (plan.startsOn !== null) {
    notes.push({ kind: 'leavesTrack', tile: plan.startsOn.tile });
  }
  if (closesOnItself) {
    notes.push({ kind: 'closesLoop', tile: first });
  } else if (plan.endsOn !== null) {
    notes.push({ kind: 'rejoinsTrack', tile: plan.endsOn.tile });
  }
  for (const piece of plan.newTiles) {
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

/** Rail level of track laid (live or dormant) or being built where the route joins it, or the lie of the land. */
export function levelOutsideRouteIn(world: TransportWorld): (tile: TileCoordinate) => number {
  const laidLevelByKey = new Map<string, number>();
  for (const railway of Object.values(world.railways)) {
    for (const trackTile of [...Object.values(railway.track), ...Object.values(railway.dormantTrack)]) {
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
