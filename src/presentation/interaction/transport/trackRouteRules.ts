// Drawing track: the router (routeTrack) works out the route on the ground
// as the transport world has it, paid for from the island's storage, and the
// route is shown as a ghost lying at the rail levels the track would have,
// bridge piers and all, with chevrons up every slope and a marker where it
// stops short. Line ends are ringed as the places to carry the line on from.

import type { TileCoordinate } from '../../../simulation';
import { tileAt } from '../../../simulation';
import { allTrackTiles, planTrack, routeTrack, type TrackPlan } from '../../../simulation/railway';
import { roadAlignmentLookup } from '../../../simulation/roads';
import { heightLevelAt } from '../../../simulation/terrain';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import type { TransportWorld } from '../../transportWorld';
import { PlanMarkers } from './planMarkers';
import { levelChangesAlong } from './levelChanges';
import type { OfferedRoute, RouteRules } from './routeRules';
import { TrackGhost } from './TrackGhost';
import type { TransportToolContext } from './transportToolContext';
import type { RouteNote } from './transportTools';

export function trackRouteRules(context: TransportToolContext): RouteRules<TrackPlan> {
  const ghost = new TrackGhost(context.markerParent, context.groundHeightAt);
  const markers = new PlanMarkers(context.markerParent, context.groundHeightAt);
  const world = () => context.transport.world();
  return {
    tool: 'drawTrack',
    route: (request) => {
      const current = world();
      const resources = resourcesFor(current, [request.from, ...(request.through ?? []), request.to]);
      const routed = routeTrack(groundOf(current), current.railways, request, current.railwaySettings, resources);
      return offered(routed.plan, routed.stop);
    },
    planDrawn: (drawnTiles) => {
      const current = world();
      return offered(planTrack(groundOf(current), current.railways, drawnTiles, current.railwaySettings, resourcesFor(current, drawnTiles)), null);
    },
    startingPoints: () => lineEndsIn(world()),
    previewOf: (fields, route) => ({ tool: 'drawTrack', ...fields, plan: route?.plan ?? null, stop: route?.stop ?? null, notes: route?.notes ?? [] }),
    show: (route) => {
      const levelOutsideRoute = levelOutsideRouteIn(world());
      ghost.show({ routeTiles: route.routeTiles, newTiles: route.plan.newTiles, levelOutsideRoute });
      markers.show(levelChangesAlong(route.routeTiles, route.plan.newTiles, levelOutsideRoute), route.stop?.tile ?? null);
    },
    clear: () => {
      ghost.clear();
      markers.clear();
    },
    lay: (routeTiles) => context.transport.commands.layTrack(routeTiles),
    dispose: () => {
      ghost.dispose();
      markers.dispose();
    },
  };
}

function offered(plan: TrackPlan, stop: OfferedRoute<TrackPlan>['stop']): OfferedRoute<TrackPlan> {
  return { plan, routeTiles: plan.routeTiles, stop, notes: trackNotesOf(plan), lengthTiles: plan.newTiles.length, isBuildable: plan.isBuildable };
}

function groundOf(world: TransportWorld) {
  return { map: world.map, heights: world.heights, roadAt: roadAlignmentLookup(world.roads), reservedTileKeys: world.reservedTileKeys };
}

/** The storage of the island the tiles are on, so the router cuts the route back to what it can pay for. */
export function resourcesFor(world: TransportWorld, tiles: readonly TileCoordinate[]) {
  const islandId = tiles.map((tile) => tileAt(world.map, tile)?.islandId ?? null).find((island) => island !== null) ?? null;
  const availableResources = islandId === null ? null : world.availableResourcesOn(islandId);
  return availableResources === null ? {} : { availableResources };
}

/** Where the stretch joins the railway, closes the loop, crosses a road and bridges water. */
function trackNotesOf(plan: TrackPlan): RouteNote[] {
  if (!plan.isBuildable) {
    return [];
  }
  const notes: RouteNote[] = [];
  if (plan.startsFrom !== null) {
    notes.push({ kind: plan.kind === 'newBranch' ? 'newBranch' : 'joinsLine', tile: plan.startsFrom });
  }
  const loopCloses = plan.kind === 'closeLoop' || plan.kind === 'firstLoop';
  const closingTile = plan.joinsOnto ?? plan.routeTiles[plan.routeTiles.length - 1];
  if (loopCloses && closingTile !== undefined) {
    notes.push({ kind: 'closesLoop', tile: closingTile });
  }
  for (const trackTile of plan.newTiles) {
    if (trackTile.hasLevelCrossing) {
      notes.push({ kind: 'levelCrossing', tile: trackTile.tile });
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

/** The ends of every open main line and branch, and of track still being laid, where the line can be carried on. */
export function lineEndsIn(world: TransportWorld): TileCoordinate[] {
  const ends: TileCoordinate[] = [];
  for (const railway of Object.values(world.railways)) {
    const line = railway.mainLine.tiles;
    if (!railway.mainLine.isLoop && line.length > 0) {
      ends.push(...[line[0], line[line.length - 1]].filter((end) => end !== undefined).map((end) => end.tile));
    }
    for (const branch of Object.values(railway.branches)) {
      const last = branch.tiles[branch.tiles.length - 1];
      if (last !== undefined) {
        ends.push(last.tile);
      }
    }
  }
  for (const works of world.trackWorks) {
    const last = works.routeTiles[works.routeTiles.length - 1];
    if (last !== undefined) {
      ends.push(last);
    }
  }
  return ends;
}

/** Laid track's rail level where the route joins it, or the lie of the land. */
export function levelOutsideRouteIn(world: TransportWorld): (tile: TileCoordinate) => number {
  const laidLevelByKey = new Map<string, number>();
  for (const railway of Object.values(world.railways)) {
    for (const trackTile of allTrackTiles(railway)) {
      laidLevelByKey.set(tileKeyOf(trackTile.tile), trackTile.railLevel);
    }
  }
  return (tile) => laidLevelByKey.get(tileKeyOf(tile)) ?? heightLevelAt(world.heights, tile);
}
