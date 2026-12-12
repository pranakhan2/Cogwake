// A see-through ghost of planned track, built with the very pieces real
// track is built from (sleepers, rails, curves, bridge piers in the water).
// The router only ever offers what can be built, so the whole ghost is one
// tint: what you see is what the builders will lay.

import { Group, type Object3D } from 'three';
import type { TileCoordinate } from '../../../simulation';
import type { TrackTile } from '../../../simulation/railway';
import { FlatMeshBuilder } from '../../entities/FlatMeshBuilder';
import { drawnPiecesOfRoute, tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { addTrackPiece } from '../../entities/railway/trackPieceGeometry';
import { ghostTrackMaterials } from '../../entities/railway/trackMaterials';
import { disposeMeshes, replaceMeshes } from '../../entities/railway/TrackLayer';

export interface GhostRoute {
  readonly routeTiles: readonly TileCoordinate[];
  readonly newTiles: readonly TrackTile[];
  readonly levelOutsideRoute: (tile: TileCoordinate) => number;
}

export class TrackGhost {
  private readonly group = new Group();

  constructor(parent: Object3D, private readonly groundHeightAt: (x: number, z: number) => number) {
    this.group.name = 'track ghost';
    this.group.renderOrder = 5;
    parent.add(this.group);
  }

  show(route: GhostRoute): void {
    const bridgeKeys = new Set(route.newTiles.filter((trackTile) => trackTile.isBridge).map((trackTile) => tileKeyOf(trackTile.tile)));
    const isBridgeAt = (tile: TileCoordinate) => bridgeKeys.has(tileKeyOf(tile));
    const builders = { matte: new FlatMeshBuilder(), metal: new FlatMeshBuilder() };
    for (const piece of drawnPiecesOfRoute(route)) {
      addTrackPiece(builders, piece, 'complete', this.groundHeightAt, isBridgeAt);
    }
    const material = ghostTrackMaterials.buildable;
    replaceMeshes(this.group, builders, 'track ghost', { matte: material, metal: material });
    for (const mesh of this.group.children) {
      mesh.renderOrder = 5;
      mesh.castShadow = false;
    }
  }

  clear(): void {
    disposeMeshes(this.group);
  }

  dispose(): void {
    this.clear();
    this.group.removeFromParent();
  }
}
