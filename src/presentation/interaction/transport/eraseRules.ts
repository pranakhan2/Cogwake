// Taking up track or road by dragging along it: the stretch between where
// the finger went down and where it is (trackStretchBetween and
// roadStretchBetween follow the rails or the road), shown in red over what
// would come up, with an amber cross where the rules refuse (a station in
// the way, say).

import { Group } from 'three';
import type { TileCoordinate } from '../../../simulation';
import { tileAt } from '../../../simulation';
import { allTrackTiles, trackStretchBetween, type TrackRemovalPlan } from '../../../simulation/railway';
import { roadStretchBetween, type RoadStretch } from '../../../simulation/roads';
import { FlatMeshBuilder } from '../../entities/FlatMeshBuilder';
import { drawnPiecesOfRailway, tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { ghostTrackMaterials } from '../../entities/railway/trackMaterials';
import { disposeMeshes, replaceMeshes } from '../../entities/railway/TrackLayer';
import { addTrackPiece } from '../../entities/railway/trackPieceGeometry';
import { edgesTowards } from '../../entities/roads/paintedRoads';
import type { TransportCommandResult } from '../../transportWorld';
import { PlanMarkers } from './planMarkers';
import type { TransportToolContext } from './transportToolContext';
import type { TransportPreview } from './transportTools';

/** What makes taking up track different from taking up road. */
export interface EraseRules<Plan> {
  readonly tool: 'removeTrack' | 'removeRoad';
  /** True where there is something to take up. */
  isOnTheLine(tile: TileCoordinate): boolean;
  stretchBetween(from: TileCoordinate, to: TileCoordinate): Plan;
  /** A stretch the game suggests, planned exactly as marked. */
  planDrawn(drawnTiles: readonly TileCoordinate[]): Plan;
  tilesOf(plan: Plan): readonly TileCoordinate[];
  canRemove(plan: Plan): boolean;
  previewOf(plan: Plan, finger: TileCoordinate | null, isWaiting: boolean): TransportPreview;
  show(plan: Plan): void;
  clear(): void;
  remove(plan: Plan): TransportCommandResult;
  dispose(): void;
}

const nothingToRemove: TrackRemovalPlan = { tilesToRemove: [], refund: {}, refusal: null };

export function trackEraseRules(context: TransportToolContext): EraseRules<TrackRemovalPlan> {
  const ghost = new Group();
  ghost.name = 'track removal ghost';
  context.markerParent.add(ghost);
  const markers = new PlanMarkers(context.markerParent, context.groundHeightAt);
  const world = () => context.transport.world();
  const railwayAt = (tile: TileCoordinate) => {
    const islandId = tileAt(world().map, tile)?.islandId ?? null;
    return islandId === null ? undefined : world().railways[islandId];
  };
  return {
    tool: 'removeTrack',
    isOnTheLine: (tile) => {
      const railway = railwayAt(tile);
      return railway !== undefined && allTrackTiles(railway).some((trackTile) => tileKeyOf(trackTile.tile) === tileKeyOf(tile));
    },
    stretchBetween: (from, to) => {
      const railway = railwayAt(from);
      return railway === undefined ? nothingToRemove : trackStretchBetween(railway, from, to, world().railwaySettings);
    },
    planDrawn: (drawnTiles) => {
      const [first] = drawnTiles;
      const railway = first === undefined ? undefined : railwayAt(first);
      const last = drawnTiles[drawnTiles.length - 1];
      return railway === undefined || first === undefined || last === undefined ? nothingToRemove : trackStretchBetween(railway, first, last, world().railwaySettings);
    },
    tilesOf: (plan) => plan.tilesToRemove,
    canRemove: (plan) => plan.refusal === null && plan.tilesToRemove.length > 0,
    previewOf: (plan, finger, isWaiting) => ({ tool: 'removeTrack', plan, finger, isWaiting }),
    show: (plan) => {
      const doomedKeys = new Set(plan.tilesToRemove.map(tileKeyOf));
      const builders = { matte: new FlatMeshBuilder(), metal: new FlatMeshBuilder() };
      for (const railway of Object.values(world().railways)) {
        const pieces = drawnPiecesOfRailway(railway);
        const bridgeKeys = new Set(pieces.filter((piece) => piece.isBridge).map((piece) => tileKeyOf(piece.tile)));
        for (const piece of pieces.filter((each) => doomedKeys.has(tileKeyOf(each.tile)))) {
          addTrackPiece(builders, piece, 'complete', context.groundHeightAt, (tile) => bridgeKeys.has(tileKeyOf(tile)));
        }
      }
      const material = ghostTrackMaterials.removal;
      replaceMeshes(ghost, builders, 'track removal ghost', { matte: material, metal: material });
      markers.show([], plan.refusal?.tile ?? null);
    },
    clear: () => {
      disposeMeshes(ghost);
      markers.clear();
    },
    remove: (plan) => context.transport.commands.removeTrack(plan.tilesToRemove),
    dispose: () => {
      disposeMeshes(ghost);
      ghost.removeFromParent();
      markers.dispose();
    },
  };
}

export function roadEraseRules(context: TransportToolContext): EraseRules<RoadStretch> {
  const roads = () => context.transport.world().roads;
  const stretch = (from: TileCoordinate, to: TileCoordinate) => roadStretchBetween(roads(), from, to, context.transport.world().roadSettings);
  return {
    tool: 'removeRoad',
    isOnTheLine: (tile) => roads().tilesByKey[tileKeyOf(tile)] !== undefined,
    stretchBetween: stretch,
    planDrawn: (drawnTiles) => {
      const [first] = drawnTiles;
      const last = drawnTiles[drawnTiles.length - 1];
      return first === undefined || last === undefined ? { tilesToRemove: [], refund: {} } : stretch(first, last);
    },
    tilesOf: (plan) => plan.tilesToRemove.map((road) => road.tile),
    canRemove: (plan) => plan.tilesToRemove.length > 0,
    previewOf: (plan, finger, isWaiting) => ({ tool: 'removeRoad', plan, finger, isWaiting }),
    show: (plan) => {
      const hasRoad = (tile: TileCoordinate) => roads().tilesByKey[tileKeyOf(tile)] !== undefined;
      context.overlay.showRoadPreview(plan.tilesToRemove.map((road) => ({ tile: road.tile, edges: edgesTowards(road.tile, hasRoad), verdict: 'removal' as const })));
    },
    clear: () => context.overlay.showRoadPreview([]),
    remove: (plan) => context.transport.commands.removeRoad(plan.tilesToRemove.map((road) => road.tile)),
    dispose: () => context.overlay.showRoadPreview([]),
  };
}
