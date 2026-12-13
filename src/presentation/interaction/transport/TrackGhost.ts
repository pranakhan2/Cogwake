// Planned track, marked out the way builders would: solid timber pegs and
// taut string along both edges (see stakeOut), over a faint chalky hint of
// the sleepers, rails, bridges and crossings to come, built with the very
// pieces real track is built from, arrows and all. Only the leg the player
// drew is staked out; the way back the game found to close the circuit is
// the chalk hint alone, so the two read apart. The router only ever offers
// what can be built, so what you see is what the builders will lay.

import { Group, type Object3D } from 'three';
import type { TileCoordinate } from '../../../simulation';
import type { PlannedTrackTile } from '../../transportWorld';
import { FlatMeshBuilder } from '../../entities/FlatMeshBuilder';
import { drawnPiecesOfRoute, tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { addTrackPiece } from '../../entities/railway/trackPieceGeometry';
import { ghostTrackMaterials, trackMatteMaterial } from '../../entities/railway/trackMaterials';
import { disposeMeshes, replaceMeshes } from '../../entities/railway/TrackLayer';
import { addStakeOut } from './stakeOut';

export interface GhostRoute {
  readonly routeTiles: readonly TileCoordinate[];
  /** A circuit's new tiles; those of the way back the game found are marked. */
  readonly newTiles: readonly (PlannedTrackTile & { readonly isReturnLeg?: boolean })[];
  readonly levelOutsideRoute: (tile: TileCoordinate) => number;
}

/** Drawn after the ground and built track, so the faint outline is never hidden by what it overlaps. */
const ghostRenderOrder = 5;

export class TrackGhost {
  private readonly outline = new Group();
  private readonly stakes = new Group();

  constructor(parent: Object3D, private readonly groundHeightAt: (x: number, z: number) => number) {
    this.outline.name = 'track ghost outline';
    this.stakes.name = 'track ghost stakes';
    parent.add(this.outline, this.stakes);
  }

  show(route: GhostRoute): void {
    const bridgeKeys = new Set(route.newTiles.filter((trackTile) => trackTile.isBridge).map((trackTile) => tileKeyOf(trackTile.tile)));
    const isBridgeAt = (tile: TileCoordinate) => bridgeKeys.has(tileKeyOf(tile));
    const returnLegKeys = new Set(route.newTiles.filter((trackTile) => trackTile.isReturnLeg === true).map((trackTile) => tileKeyOf(trackTile.tile)));
    const outline = { matte: new FlatMeshBuilder(), metal: new FlatMeshBuilder() };
    const stakes = { matte: new FlatMeshBuilder(), metal: new FlatMeshBuilder() };
    drawnPiecesOfRoute(route).forEach((piece, index) => {
      addTrackPiece(outline, piece, 'complete', this.groundHeightAt, isBridgeAt);
      if (!returnLegKeys.has(tileKeyOf(piece.tile))) {
        addStakeOut(stakes.matte, piece, index);
      }
    });
    const faint = ghostTrackMaterials.buildable;
    replaceMeshes(this.outline, outline, 'track ghost outline', { matte: faint, metal: faint });
    replaceMeshes(this.stakes, stakes, 'track ghost stakes', { matte: trackMatteMaterial, metal: trackMatteMaterial });
    for (const mesh of this.outline.children) {
      mesh.renderOrder = ghostRenderOrder;
      mesh.castShadow = false;
    }
  }

  clear(): void {
    disposeMeshes(this.outline);
    disposeMeshes(this.stakes);
  }

  dispose(): void {
    this.clear();
    this.outline.removeFromParent();
    this.stakes.removeFromParent();
  }
}
