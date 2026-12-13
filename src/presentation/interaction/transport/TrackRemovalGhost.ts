// The track a tap of the Remove tool would take up, drawn in red over the
// rails: a dormant line whole, or the stretch of track in service from
// junction to junction through the tapped tile.

import { Group, type Object3D } from 'three';
import type { TileCoordinate } from '../../../simulation';
import { FlatMeshBuilder } from '../../entities/FlatMeshBuilder';
import { drawnDormantPiecesOf, drawnPiecesOfRailway, tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { ghostTrackMaterials } from '../../entities/railway/trackMaterials';
import { disposeMeshes, replaceMeshes } from '../../entities/railway/TrackLayer';
import { addTrackPiece } from '../../entities/railway/trackPieceGeometry';
import type { TransportWorld } from '../../transportWorld';

export class TrackRemovalGhost {
  private readonly ghost = new Group();
  private shownKey = '';

  constructor(parent: Object3D, private readonly groundHeightAt: (x: number, z: number) => number) {
    this.ghost.name = 'track removal ghost';
    parent.add(this.ghost);
  }

  show(world: TransportWorld, tiles: readonly TileCoordinate[]): void {
    const doomedKeys = new Set(tiles.map(tileKeyOf));
    const key = [...doomedKeys].join(';');
    if (key === this.shownKey) {
      return;
    }
    this.shownKey = key;
    const builders = { matte: new FlatMeshBuilder(), metal: new FlatMeshBuilder() };
    for (const railway of Object.values(world.railways)) {
      const pieces = [...drawnPiecesOfRailway(railway), ...drawnDormantPiecesOf(railway)];
      const bridgeKeys = new Set(pieces.filter((piece) => piece.isBridge).map((piece) => tileKeyOf(piece.tile)));
      for (const piece of pieces.filter((each) => doomedKeys.has(tileKeyOf(each.tile)))) {
        addTrackPiece(builders, piece, 'complete', this.groundHeightAt, (tile) => bridgeKeys.has(tileKeyOf(tile)));
      }
    }
    const material = ghostTrackMaterials.removal;
    replaceMeshes(this.ghost, builders, 'track removal ghost', { matte: material, metal: material });
  }

  clear(): void {
    this.shownKey = '';
    disposeMeshes(this.ghost);
  }

  dispose(): void {
    this.clear();
    this.ghost.removeFromParent();
  }
}
