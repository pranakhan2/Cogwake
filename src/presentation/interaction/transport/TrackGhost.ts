// A see-through ghost of planned track, built with the very pieces real
// track is built from (sleepers, rails, curves, bridge piers in the water),
// tinted warm where it can be built and red from the first refused tile on.
// Also shows track about to be removed, all in red.

import { Group, type Object3D } from 'three';
import type { TileCoordinate } from '../../../simulation';
import type { TrackTile } from '../../../simulation/railway';
import { FlatMeshBuilder } from '../../entities/FlatMeshBuilder';
import { drawnPiecesOfRoute, tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { addTrackPiece } from '../../entities/railway/trackPieceGeometry';
import { ghostTrackMaterials, type GhostVerdict } from '../../entities/railway/trackMaterials';
import { disposeMeshes, replaceMeshes } from '../../entities/railway/TrackLayer';
import type { TrackBuilders } from '../../entities/railway/trackBedGeometry';

export interface GhostRoute {
  readonly routeTiles: readonly TileCoordinate[];
  readonly newTiles: readonly TrackTile[];
  readonly levelOutsideRoute: (tile: TileCoordinate) => number;
  /** Tiles from this index along the route on are drawn red; the route length or more means none are. */
  readonly firstRefusedIndex: number;
}

export class TrackGhost {
  private readonly groups: Readonly<Record<GhostVerdict, Group>> = { buildable: new Group(), refused: new Group() };

  constructor(parent: Object3D, private readonly groundHeightAt: (x: number, z: number) => number) {
    for (const group of Object.values(this.groups)) {
      group.name = 'track ghost';
      group.renderOrder = 5;
      parent.add(group);
    }
  }

  show(route: GhostRoute): void {
    const pieces = drawnPiecesOfRoute(route);
    const indexByKey = new Map(route.routeTiles.map((tile, index) => [tileKeyOf(tile), index]));
    const bridgeKeys = new Set(route.newTiles.filter((trackTile) => trackTile.isBridge).map((trackTile) => tileKeyOf(trackTile.tile)));
    const isBridgeAt = (tile: TileCoordinate) => bridgeKeys.has(tileKeyOf(tile));
    const builders: Record<GhostVerdict, TrackBuilders> = { buildable: createBuilders(), refused: createBuilders() };
    for (const piece of pieces) {
      const verdict: GhostVerdict = (indexByKey.get(tileKeyOf(piece.tile)) ?? 0) >= route.firstRefusedIndex ? 'refused' : 'buildable';
      addTrackPiece(builders[verdict], piece, 'complete', this.groundHeightAt, isBridgeAt);
    }
    for (const verdict of ['buildable', 'refused'] as const) {
      const material = ghostTrackMaterials[verdict];
      replaceMeshes(this.groups[verdict], builders[verdict], `track ghost (${verdict})`, { matte: material, metal: material });
      for (const mesh of this.groups[verdict].children) {
        mesh.renderOrder = 5;
        mesh.castShadow = false;
      }
    }
  }

  clear(): void {
    disposeMeshes(this.groups.buildable);
    disposeMeshes(this.groups.refused);
  }

  dispose(): void {
    this.clear();
    for (const group of Object.values(this.groups)) {
      group.removeFromParent();
    }
  }
}

function createBuilders(): TrackBuilders {
  return { matte: new FlatMeshBuilder(), metal: new FlatMeshBuilder() };
}
