// Drawing a road: the game's router works out the road (on the world as it
// will be once open works finish, paid for from the island's storage), following
// road already there where that is as good, crossing track as a level
// crossing and ending at a building's door. Dead ends of the road network
// are ringed as places to carry a road on from.

import type { TileCoordinate } from '../../../simulation';
import type { RoadNetwork, RoadPlan } from '../../../simulation/roads';
import { heightLevelAt } from '../../../simulation/terrain';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { levelChangesAlong } from './levelChanges';
import { PlanMarkers } from './planMarkers';
import { RoadGhost } from './RoadGhost';
import type { OfferedRoute, RouteRules } from './routeRules';
import { middleOf, stopMarkerTile } from './trackRouteRules';
import type { TransportToolContext } from './transportToolContext';
import type { RouteNote } from './transportTools';

export function roadRouteRules(context: TransportToolContext): RouteRules<RoadPlan> {
  const ghost = new RoadGhost(context.markerParent, context.overlay, context.groundHeightAt);
  const markers = new PlanMarkers(context.markerParent, context.groundHeightAt);
  const world = () => context.transport.world();
  return {
    tool: 'drawRoad',
    route: (request) => {
      const routed = context.transport.planner.routeRoad(request);
      return offered(routed.plan, routed.stop, world().roads);
    },
    planDrawn: (drawnTiles) => offered(context.transport.planner.planRoad(drawnTiles), null, world().roads),
    startingPoints: () => deadEndsOf(world().roads),
    previewOf: (fields, route) => ({ tool: 'drawRoad', ...fields, plan: route?.plan ?? null, stop: route?.stop ?? null, notes: route?.notes ?? [] }),
    show: (route) => {
      const current = world();
      ghost.show(route.routeTiles, route.plan.newTiles, current.roads);
      const levelOf = (tile: TileCoordinate) => current.roads.tilesByKey[tileKeyOf(tile)]?.level ?? heightLevelAt(current.heights, tile);
      const newTiles = route.plan.newTiles.map((road) => ({ tile: road.tile, railLevel: road.level }));
      markers.show(levelChangesAlong(route.routeTiles, newTiles, levelOf), stopMarkerTile(route.stop));
    },
    clear: () => {
      ghost.clear();
      markers.clear();
    },
    lay: (route) => context.transport.commands.layRoad(route.routeTiles),
    dispose: () => {
      ghost.dispose();
      markers.dispose();
    },
  };
}

function offered(plan: RoadPlan, stop: OfferedRoute<RoadPlan>['stop'], roads: RoadNetwork): OfferedRoute<RoadPlan> {
  return { plan, routeTiles: plan.routeTiles, stop, notes: roadNotesOf(plan, roads), lengthTiles: plan.newTiles.length, isBuildable: plan.isBuildable };
}

/** Where the road joins road already there, crosses track and bridges water. */
function roadNotesOf(plan: RoadPlan, roads: RoadNetwork): RouteNote[] {
  if (!plan.isBuildable) {
    return [];
  }
  const ends = [plan.routeTiles[0], plan.routeTiles[plan.routeTiles.length - 1]].filter((tile) => tile !== undefined);
  const notes: RouteNote[] = ends.filter((tile) => roads.tilesByKey[tileKeyOf(tile)] !== undefined).map((tile) => ({ kind: 'joinsRoad', tile }));
  notes.push(...plan.levelCrossings.map((tile): RouteNote => ({ kind: 'levelCrossing', tile })));
  notes.push(...plan.bridges.map((bridge): RouteNote => ({ kind: 'bridge', tile: middleOf(bridge.fromBank, bridge.toBank) })));
  return notes;
}

/** Road tiles with only one road neighbour: the ends a new road most often carries on from. */
function deadEndsOf(roads: RoadNetwork): TileCoordinate[] {
  const hasRoad = (column: number, row: number) => roads.tilesByKey[`${column},${row}`] !== undefined;
  return Object.values(roads.tilesByKey)
    .map((road) => road.tile)
    .filter(({ column, row }) => [hasRoad(column + 1, row), hasRoad(column - 1, row), hasRoad(column, row + 1), hasRoad(column, row - 1)].filter(Boolean).length === 1);
}
