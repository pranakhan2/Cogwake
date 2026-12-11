// Removing track or roads by dragging over them: the track that would come
// up is shown as a red ghost over the real track (with a red cross where the
// rules refuse, say at a station in the way), and doomed road is painted
// red on the ground.

import type { TileCoordinate } from '../../../simulation';
import { tileAt } from '../../../simulation';
import { planTrackRemoval, type TrackRemovalPlan } from '../../../simulation/railway';
import { planRoadRemoval, type RoadTile } from '../../../simulation/roads';
import { FlatMeshBuilder } from '../../entities/FlatMeshBuilder';
import { drawnPiecesOfRailway, tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { ghostTrackMaterials } from '../../entities/railway/trackMaterials';
import { disposeMeshes, replaceMeshes } from '../../entities/railway/TrackLayer';
import { addTrackPiece } from '../../entities/railway/trackPieceGeometry';
import { edgesTowards } from '../../entities/roads/paintedRoads';
import { Group } from 'three';
import { PlanMarkers } from './planMarkers';
import type { StrokeRules } from './StrokeTool';
import type { TransportToolContext } from './transportToolContext';

const nothingToRemove: TrackRemovalPlan = { tilesToRemove: [], refund: {}, refusal: null };

export function trackRemovalRules(context: TransportToolContext): StrokeRules<TrackRemovalPlan> {
  const ghost = new Group();
  ghost.name = 'track removal ghost';
  context.markerParent.add(ghost);
  const markers = new PlanMarkers(context.markerParent, context.groundHeightAt);
  return {
    tool: 'removeTrack',
    fewestTiles: 1,
    plan: (drawnTiles) => {
      const world = context.transport.world();
      const islandId = drawnTiles.map((tile) => tileAt(world.map, tile)?.islandId ?? null).find((island) => island !== null) ?? null;
      const railway = islandId === null ? undefined : world.railways[islandId];
      return railway === undefined ? nothingToRemove : planTrackRemoval(railway, drawnTiles, world.railwaySettings);
    },
    show: (plan, drawnTiles) => {
      const world = context.transport.world();
      const doomedKeys = new Set(plan.tilesToRemove.map(tileKeyOf));
      const builders = { matte: new FlatMeshBuilder(), metal: new FlatMeshBuilder() };
      for (const railway of Object.values(world.railways)) {
        const pieces = drawnPiecesOfRailway(railway);
        const bridgeKeys = new Set(pieces.filter((piece) => piece.isBridge).map((piece) => tileKeyOf(piece.tile)));
        for (const piece of pieces) {
          if (doomedKeys.has(tileKeyOf(piece.tile))) {
            addTrackPiece(builders, piece, 'complete', context.groundHeightAt, (tile) => bridgeKeys.has(tileKeyOf(tile)));
          }
        }
      }
      const material = ghostTrackMaterials.refused;
      replaceMeshes(ghost, builders, 'track removal ghost', { matte: material, metal: material });
      const refusedTile = plan.refusal?.tile ?? (plan.tilesToRemove.length === 0 ? (drawnTiles[0] ?? null) : null);
      markers.show([], refusedTile);
    },
    clear: () => {
      disposeMeshes(ghost);
      markers.clear();
    },
    previewOf: (plan, isPending) => ({ tool: 'removeTrack', plan, isPending }),
    canSubmit: (plan) => plan.refusal === null && plan.tilesToRemove.length > 0,
    submit: (drawnTiles) => context.transport.commands.removeTrack(drawnTiles),
    dispose: () => {
      disposeMeshes(ghost);
      ghost.removeFromParent();
      markers.dispose();
    },
  };
}

export function roadRemovalRules(context: TransportToolContext): StrokeRules<readonly RoadTile[]> {
  return {
    tool: 'removeRoad',
    fewestTiles: 1,
    plan: (drawnTiles) => planRoadRemoval(context.transport.world().roads, drawnTiles),
    show: (tiles) => {
      const roads = context.transport.world().roads;
      const hasRoad = (tile: TileCoordinate) => roads.tilesByKey[tileKeyOf(tile)] !== undefined;
      context.overlay.showRoadPreview(tiles.map((road) => ({ tile: road.tile, edges: edgesTowards(road.tile, hasRoad), verdict: 'removal' as const })));
    },
    clear: () => context.overlay.showRoadPreview([]),
    previewOf: (tiles, isPending) => ({ tool: 'removeRoad', tiles, isPending }),
    canSubmit: (tiles) => tiles.length > 0,
    submit: (drawnTiles) => context.transport.commands.removeRoad(drawnTiles),
    dispose: () => context.overlay.showRoadPreview([]),
  };
}
