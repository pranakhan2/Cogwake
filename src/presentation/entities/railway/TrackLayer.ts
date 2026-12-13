// Draws every island's railway: all track in service, bridges, junctions,
// level crossings and station platforms gathered into one matte and one
// metal mesh (two draw calls however long the railway grows); dormant track
// (built, but not part of a loop yet) dull and unlit beside it, with a
// marker post at each open end; and, apart from them, the stretches the
// builders are still laying, tile by tile at whatever stage each has
// reached. When a line wakes it glows warmly for a moment. Rebuilt when the
// railway changes; the works are rebuilt only when a tile moves on to its
// next stage.

import { Group, Mesh, type BufferGeometry, type Material } from 'three';
import type { TileCoordinate, TileMap } from '../../../simulation';
import { tileAt } from '../../../simulation';
import type { LoopRailway } from '../../../simulation/loopRailway';
import type { TrackWork } from '../../transportWorld';
import { FlatMeshBuilder } from '../FlatMeshBuilder';
import { drawnDormantPiecesOf, drawnPiecesOfRailway, drawnPiecesOfRoute, tileKeyOf, type DrawnTrackPiece } from './drawnTrackPieces';
import { addStationPlatform, stationPlatformsOf } from './stationPlatforms';
import { stageOfBuiltFraction, type TrackBuilders, type TrackBuildStage } from './trackBedGeometry';
import { railRunsOf } from './railRuns';
import { addOpenEndMarker } from './trackFittings';
import { dormantTrackMaterials, trackMatteMaterial, trackMetalMaterial, wakeGlowMaterial } from './trackMaterials';
import { addTrackPiece } from './trackPieceGeometry';

/** How long a freshly woken line glows, and how bright it starts. */
const wakeGlowSeconds = 1.6;
const wakeGlowStartOpacity = 0.85;

export class TrackLayer {
  readonly object = new Group();
  private readonly laidTrack = new Group();
  private readonly dormantTrack = new Group();
  private readonly wakeGlow = new Group();
  private readonly works = new Group();
  /** Dormant tiles as last drawn, to see which have just woken; null before the first drawing, so nothing glows on loading. */
  private dormantKeys: ReadonlySet<string> | null = null;
  private wakeGlowLeftSeconds = 0;

  constructor(private readonly groundHeightAt: (x: number, z: number) => number) {
    this.object.name = 'railways';
    this.laidTrack.name = 'laid track';
    this.dormantTrack.name = 'dormant track';
    this.wakeGlow.name = 'wake glow';
    this.works.name = 'track works';
    this.object.add(this.laidTrack, this.dormantTrack, this.wakeGlow, this.works);
  }

  /** Redraws all laid track, live and dormant. Call after the ground under it has been graded. */
  showRailways(railways: readonly LoopRailway[]): void {
    const live = createBuilders();
    const dormant = createBuilders();
    const glow = createBuilders();
    const dormantKeys = new Set<string>();
    for (const railway of railways) {
      const pieces = drawnPiecesOfRailway(railway);
      const dormantPieces = drawnDormantPiecesOf(railway);
      const pieceByKey = new Map([...pieces, ...dormantPieces].map((piece) => [tileKeyOf(piece.tile), piece]));
      const isBridgeAt = (tile: TileCoordinate) => pieceByKey.get(tileKeyOf(tile))?.isBridge ?? false;
      for (const piece of pieces) {
        addTrackPiece(live, piece, 'complete', this.groundHeightAt, isBridgeAt);
        if (this.dormantKeys?.has(tileKeyOf(piece.tile)) === true) {
          addTrackPiece(glow, piece, 'complete', this.groundHeightAt, isBridgeAt);
        }
      }
      for (const piece of dormantPieces) {
        dormantKeys.add(tileKeyOf(piece.tile));
        addTrackPiece(dormant, piece, 'complete', this.groundHeightAt, isBridgeAt);
        const [mainRun] = railRunsOf(piece);
        if ((piece.shape === 'bufferStop' || piece.shape === 'lone') && mainRun !== undefined) {
          addOpenEndMarker(live, mainRun);
        }
      }
      for (const platform of stationPlatformsOf(railway, pieces)) {
        addStationPlatform(live, platform, (tile) => pieceByKey.get(tileKeyOf(tile)), this.groundHeightAt);
      }
      for (const platform of stationPlatformsOf(railway, dormantPieces, Object.values(railway.closedStations))) {
        addStationPlatform(dormant, platform, (tile) => pieceByKey.get(tileKeyOf(tile)), this.groundHeightAt);
      }
    }
    replaceMeshes(this.laidTrack, live, 'laid track');
    replaceMeshes(this.dormantTrack, dormant, 'dormant track', dormantTrackMaterials);
    if (!glow.matte.isEmpty || !glow.metal.isEmpty) {
      replaceMeshes(this.wakeGlow, glow, 'wake glow', { matte: wakeGlowMaterial, metal: wakeGlowMaterial });
      this.wakeGlowLeftSeconds = wakeGlowSeconds;
    }
    this.dormantKeys = dormantKeys;
  }

  /** Fades the glow over a line that has just woken. */
  update(deltaSeconds: number): void {
    if (this.wakeGlowLeftSeconds <= 0) {
      return;
    }
    this.wakeGlowLeftSeconds = Math.max(0, this.wakeGlowLeftSeconds - deltaSeconds);
    wakeGlowMaterial.opacity = wakeGlowStartOpacity * (this.wakeGlowLeftSeconds / wakeGlowSeconds);
    if (this.wakeGlowLeftSeconds === 0) {
      disposeMeshes(this.wakeGlow);
    }
  }

  /** Redraws the stretches being built, each tile at its stage. */
  showWorks(works: readonly TrackWork[], railways: Readonly<Record<string, LoopRailway>>, map: TileMap): void {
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
    disposeMeshes(this.dormantTrack);
    disposeMeshes(this.wakeGlow);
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

function laidLevelAt(railway: LoopRailway | undefined, tile: TileCoordinate): number {
  return (railway?.track[tileKeyOf(tile)] ?? railway?.dormantTrack[tileKeyOf(tile)])?.railLevel ?? 0;
}

function createBuilders(): TrackBuilders {
  return { matte: new FlatMeshBuilder(), metal: new FlatMeshBuilder() };
}

/** Swaps a group's meshes for new ones built from the builders, freeing the old geometry. */
export function replaceMeshes(group: Group, builders: TrackBuilders, name: string, materials: { readonly matte: Material; readonly metal: Material } = { matte: trackMatteMaterial, metal: trackMetalMaterial }): void {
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
