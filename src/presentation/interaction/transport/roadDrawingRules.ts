// Drawing a road: every new tile of the stroke is planned by the road rules
// (planRoad) and painted on the ground as a ghost road, warm where it can be
// built and red from the first refused tile, with a ghost timber bridge over
// water, chevrons up every slope and a red cross at the first refusal.

import { Group, Mesh } from 'three';
import type { TileCoordinate } from '../../../simulation';
import { tileAt } from '../../../simulation';
import { planRoad, type RoadPlan } from '../../../simulation/roads';
import { heightLevelAt } from '../../../simulation/terrain';
import { FlatMeshBuilder } from '../../entities/FlatMeshBuilder';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { ghostTrackMaterials } from '../../entities/railway/trackMaterials';
import { previewRoadTiles } from '../../entities/roads/paintedRoads';
import { addRoadBridgeTile } from '../../entities/roads/roadBridgeGeometry';
import { PlanMarkers } from './planMarkers';
import type { StrokeRules } from './StrokeTool';
import type { TransportToolContext } from './transportToolContext';
import { levelChangesAlong } from './trackDrawingRules';

export function roadDrawingRules(context: TransportToolContext): StrokeRules<RoadPlan> {
  const markers = new PlanMarkers(context.markerParent, context.groundHeightAt);
  const bridgeGhost = new Group();
  bridgeGhost.name = 'road bridge ghost';
  context.markerParent.add(bridgeGhost);
  const clearBridges = () => {
    for (const child of [...bridgeGhost.children]) {
      if (child instanceof Mesh) {
        child.geometry.dispose();
      }
      bridgeGhost.remove(child);
    }
  };
  return {
    tool: 'drawRoad',
    fewestTiles: 2,
    plan: (drawnTiles) => {
      const world = context.transport.world();
      const islandId = drawnTiles.map((tile) => tileAt(world.map, tile)?.islandId ?? null).find((island) => island !== null) ?? null;
      const availableResources = islandId === null ? null : world.availableResourcesOn(islandId);
      const ground = { map: world.map, heights: world.heights, railways: world.railways, reservedTileKeys: world.reservedTileKeys };
      return planRoad(ground, world.roads, drawnTiles, world.roadSettings, availableResources === null ? {} : { availableResources });
    },
    show: (plan, drawnTiles) => {
      const world = context.transport.world();
      const routeTiles = plan.routeTiles.length > 0 ? plan.routeTiles : drawnTiles;
      const [refusal] = plan.refusals;
      const refusedTile = refusal !== undefined && 'tile' in refusal ? refusal.tile : null;
      const refusedIndex = refusedTile === null ? -1 : routeTiles.findIndex((tile) => tile.column === refusedTile.column && tile.row === refusedTile.row);
      const firstRefusedIndex = plan.isBuildable ? routeTiles.length : refusedIndex >= 0 ? refusedIndex : 0;
      const painted = previewRoadTiles(routeTiles, world.roads, 'buildable').map((tile, index) => ({ ...tile, verdict: index >= firstRefusedIndex ? ('refused' as const) : ('buildable' as const) }));
      context.overlay.showRoadPreview(painted);
      showBridges(plan, painted, firstRefusedIndex);
      const levelOf = (tile: TileCoordinate) => world.roads.tilesByKey[tileKeyOf(tile)]?.level ?? heightLevelAt(world.heights, tile);
      const newTiles = plan.newTiles.map((road) => ({ tile: road.tile, railLevel: road.level }));
      markers.show(levelChangesAlong(routeTiles, newTiles, levelOf), refusedTile);
    },
    clear: () => {
      context.overlay.showRoadPreview([]);
      clearBridges();
      markers.clear();
    },
    previewOf: (plan, isPending) => ({ tool: 'drawRoad', plan, firstRefusal: plan.refusals[0] ?? null, isPending }),
    canSubmit: (plan) => plan.isBuildable,
    submit: (drawnTiles) => context.transport.commands.layRoad(drawnTiles),
    dispose: () => {
      clearBridges();
      bridgeGhost.removeFromParent();
      markers.dispose();
    },
  };

  function showBridges(plan: RoadPlan, painted: ReturnType<typeof previewRoadTiles>, firstRefusedIndex: number): void {
    clearBridges();
    const routeIndexByKey = new Map(painted.map((tile, index) => [tileKeyOf(tile.tile), index]));
    for (const verdict of ['buildable', 'refused'] as const) {
      const builder = new FlatMeshBuilder();
      for (const road of plan.newTiles) {
        const index = routeIndexByKey.get(tileKeyOf(road.tile)) ?? 0;
        const tileVerdict = index >= firstRefusedIndex ? 'refused' : 'buildable';
        const edges = painted[index]?.edges;
        if (road.isBridge && tileVerdict === verdict && edges !== undefined) {
          addRoadBridgeTile(builder, { column: road.tile.column, row: road.tile.row, level: road.level, edges, builtFraction: 1 }, context.groundHeightAt);
        }
      }
      if (!builder.isEmpty) {
        const mesh = new Mesh(builder.build(), ghostTrackMaterials[verdict]);
        mesh.renderOrder = 5;
        bridgeGhost.add(mesh);
      }
    }
  }
}
