// Draws every island's railway: all laid track, bridges, buffer stops,
// junctions, level crossings and station platforms gathered into one matte
// and one metal mesh (two draw calls however long the railway grows), and,
// apart from them, the stretches the builders are still laying, tile by
// tile at whatever stage each has reached. Rebuilt when the railway changes;
// the works are rebuilt only when a tile moves on to its next stage.

import { Group, Mesh, type BufferGeometry, type Material } from 'three';
import type { TileCoordinate, TileMap } from '../../../simulation';
import { tileAt } from '../../../simulation';
import type { Railway } from '../../../simulation/railway';
import type { TrackWork } from '../../transportWorld';
import { FlatMeshBuilder } from '../FlatMeshBuilder';
import { drawnPiecesOfRailway, drawnPiecesOfRoute, tileKeyOf, type DrawnTrackPiece } from './drawnTrackPieces';
import { addStationPlatform, stationPlatformsOf } from './stationPlatforms';
import { stageOfBuiltFraction, type TrackBuilders, type TrackBuildStage } from './trackBedGeometry';
import { trackMatteMaterial, trackMetalMaterial } from './trackMaterials';
import { addTrackPiece } from './trackPieceGeometry';

export class TrackLayer {
  readonly object = new Group();
  private readonly laidTrack = new Group();
  private readonly works = new Group();

  constructor(private readonly groundHeightAt: (x: number, z: number) => number) {
    this.object.name = 'railways';
    this.laidTrack.name = 'laid track';
    this.works.name = 'track works';
    this.object.add(this.laidTrack, this.works);
  }

  /** Redraws all laid track. Call after the ground under it has been graded. */
  showRailways(railways: readonly Railway[]): void {
    const builders = createBuilders();
    for (const railway of railways) {
      const pieces = drawnPiecesOfRailway(railway);
      const pieceByKey = new Map(pieces.map((piece) => [tileKeyOf(piece.tile), piece]));
      const isBridgeAt = (tile: TileCoordinate) => pieceByKey.get(tileKeyOf(tile))?.isBridge ?? false;
      for (const piece of pieces) {
        addTrackPiece(builders, piece, 'complete', this.groundHeightAt, isBridgeAt);
      }
      for (const platform of stationPlatformsOf(railway, pieces)) {
        addStationPlatform(builders, platform, (tile) => pieceByKey.get(tileKeyOf(tile)), this.groundHeightAt);
      }
    }
    replaceMeshes(this.laidTrack, builders, 'laid track');
  }

  /** Redraws the stretches being built, each tile at its stage. */
  showWorks(works: readonly TrackWork[], railways: Readonly<Record<string, Railway>>, map: TileMap): void {
    const builders = createBuilders();
    for (const work of works) {
      const railway = railways[work.islandId];
      const pieces = drawnPiecesOfRoute({ routeTiles: work.routeTiles, newTiles: work.newTiles, levelOutsideRoute: (tile) => laidLevelAt(railway, tile) });
      const isBridgeAt = (tile: TileCoordinate) => tileAt(map, tile)?.terrain === 'ocean';
      for (const piece of pieces) {
        addTrackPiece(builders, piece, stageOf(work, piece), this.groundHeightAt, isBridgeAt);
      }
    }
    replaceMeshes(this.works, builders, 'track works');
  }

  dispose(): void {
    disposeMeshes(this.laidTrack);
    disposeMeshes(this.works);
  }
}

/** The stage of every tile of every work, as one string: when it changes, the works are redrawn. */
export function worksStageKey(works: readonly TrackWork[]): string {
  return works
    .map((work) => work.newTiles.map((trackTile) => `${tileKeyOf(trackTile.tile)}:${stageOfBuiltFraction(work.builtFractionByTileKey[tileKeyOf(trackTile.tile)] ?? 0)}`).join(';'))
    .join('|');
}

function stageOf(work: TrackWork, piece: DrawnTrackPiece): TrackBuildStage {
  return stageOfBuiltFraction(work.builtFractionByTileKey[tileKeyOf(piece.tile)] ?? 0);
}

function laidLevelAt(railway: Railway | undefined, tile: TileCoordinate): number {
  const all = railway === undefined ? [] : [...railway.mainLine.tiles, ...Object.values(railway.branches).flatMap((branch) => branch.tiles)];
  return all.find((trackTile) => trackTile.tile.column === tile.column && trackTile.tile.row === tile.row)?.railLevel ?? 0;
}

function createBuilders(): TrackBuilders {
  return { matte: new FlatMeshBuilder(), metal: new FlatMeshBuilder() };
}

/** Swaps a group's meshes for new ones built from the builders, freeing the old geometry. */
export function replaceMeshes(group: Group, builders: TrackBuilders, name: string, materials: { matte: Material; metal: Material } = { matte: trackMatteMaterial, metal: trackMetalMaterial }): void {
  disposeMeshes(group);
  for (const [finish, builder] of [['matte', builders.matte], ['metal', builders.metal]] as const) {
    if (builder.isEmpty) {
      continue;
    }
    const mesh = new Mesh(builder.build(), materials[finish]);
    mesh.name = `${name} (${finish})`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

export function disposeMeshes(group: Group): void {
  for (const child of [...group.children]) {
    if (child instanceof Mesh) {
      (child.geometry as BufferGeometry).dispose();
    }
    group.remove(child);
  }
}
