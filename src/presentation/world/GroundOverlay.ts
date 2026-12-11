// Markings painted onto the ground by the terrain's own shader: the tiles a
// chosen building may stand on, the tile under the pointer, candidate
// harbours while charting a sea route, the roads (built, being built,
// planned and marked for removal; see roadPaintShader) and the height guide
// shown while drawing track or roads. Painting them in the ground shader
// keeps them soft, on every bump, and free of flicker. The ground also gets
// fine per-pixel mottling here.

import { DataTexture, NearestFilter, RGBAFormat, UnsignedByteType, Vector2, Vector4 } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import type { TileCoordinate } from '../../simulation';
import { groundOverlayFragmentChunk, groundOverlayFragmentDeclarations } from './groundOverlayShader';
import { landBaseHeight, levelHeight } from './levelHeights';

/** What the hovered tile marker says about the tile under the pointer. */
export type HoverVerdict = 'valid' | 'invalid' | 'neutral';

/** The four edges of a tile a road can leave by. */
export interface RoadEdges {
  readonly north: boolean;
  readonly east: boolean;
  readonly south: boolean;
  readonly west: boolean;
}

/** One tile of road as the ground paints it. */
export interface PaintedRoadTile {
  readonly tile: TileCoordinate;
  readonly edges: RoadEdges;
  /** How far the road is built, 0 (staked out) to 1 (finished). */
  readonly builtFraction: number;
  /** Road bridges are models of their own; the ground under them is left unpainted. */
  readonly isBridge: boolean;
}

export type RoadPreviewVerdict = 'buildable' | 'refused' | 'removal';

export interface RoadPreviewTile {
  readonly tile: TileCoordinate;
  readonly edges: RoadEdges;
  readonly verdict: RoadPreviewVerdict;
}

/** How quickly the tile highlights and the height guide fade in and out, per second. */
const overlayFadeRate = 6;
const maximumMaskValue = 255;
const roadFlag = 16;
const bridgeFlag = 32;
const previewCodes: Readonly<Record<RoadPreviewVerdict, number>> = { buildable: 1, refused: 2, removal: 3 };

export class GroundOverlay {
  private readonly tileMask: DataTexture;
  private readonly maskBytes: Uint8Array;
  private readonly roadMask: DataTexture;
  private readonly roadBytes: Uint8Array;
  private targetStrength = 0;
  private targetHeightGuide = 0;
  private readonly uniforms = {
    overlayTileMask: { value: null as DataTexture | null },
    roadMask: { value: null as DataTexture | null },
    overlayMapSize: { value: new Vector2() },
    overlayStrength: { value: 0 },
    overlayTime: { value: 0 },
    /** xy: hovered tile; z: 1 if shown; w: 1 valid, 0 invalid, 0.5 neutral. */
    overlayHover: { value: new Vector4(0, 0, 0, 0.5) },
    heightGuideStrength: { value: 0 },
    landBaseHeight: { value: landBaseHeight },
    levelHeight: { value: levelHeight },
  };

  constructor(private readonly mapWidthTiles: number, private readonly mapHeightTiles: number) {
    this.maskBytes = new Uint8Array(mapWidthTiles * mapHeightTiles * 4);
    this.tileMask = createMaskTexture(this.maskBytes, mapWidthTiles, mapHeightTiles);
    this.roadBytes = new Uint8Array(mapWidthTiles * mapHeightTiles * 4);
    this.roadMask = createMaskTexture(this.roadBytes, mapWidthTiles, mapHeightTiles);
    this.uniforms.overlayTileMask.value = this.tileMask;
    this.uniforms.roadMask.value = this.roadMask;
    this.uniforms.overlayMapSize.value.set(mapWidthTiles, mapHeightTiles);
  }

  /** Hooks the overlay into the ground material's shader. */
  patchGroundShader(shader: WebGLProgramParametersWithUniforms): void {
    Object.assign(shader.uniforms, this.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 groundWorldPosition;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngroundWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${groundOverlayFragmentDeclarations}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${groundOverlayFragmentChunk}`);
  }

  /**
   * Marks tiles: `highlighted` tiles get the soft fill (valid placement
   * sites), `candidate` tiles a pulsing ring (harbours a route can reach).
   * Pass empty arrays and call `hideTiles` to clear.
   */
  showTiles(highlighted: readonly TileCoordinate[], candidates: readonly TileCoordinate[]): void {
    this.maskBytes.fill(0);
    for (const tile of highlighted) {
      this.writeByte(this.maskBytes, tile, 0, maximumMaskValue);
    }
    for (const tile of candidates) {
      this.writeByte(this.maskBytes, tile, 1, maximumMaskValue);
    }
    this.tileMask.needsUpdate = true;
    this.targetStrength = 1;
  }

  hideTiles(): void {
    this.targetStrength = 0;
  }

  showHover(tile: TileCoordinate | null, verdict: HoverVerdict): void {
    const verdictValue = verdict === 'valid' ? 1 : verdict === 'invalid' ? 0 : 0.5;
    this.uniforms.overlayHover.value.set(tile?.column ?? 0, tile?.row ?? 0, tile === null ? 0 : 1, verdictValue);
  }

  /** Replaces every road on the ground. Previews are kept. */
  paintRoads(roads: readonly PaintedRoadTile[]): void {
    for (let index = 0; index < this.roadBytes.length; index += 4) {
      this.roadBytes[index] = 0;
      this.roadBytes[index + 1] = 0;
    }
    for (const road of roads) {
      const flags = edgeBits(road.edges) | roadFlag | (road.isBridge ? bridgeFlag : 0);
      this.writeByte(this.roadBytes, road.tile, 0, flags);
      this.writeByte(this.roadBytes, road.tile, 1, Math.round(Math.min(Math.max(road.builtFraction, 0), 1) * maximumMaskValue));
    }
    this.roadMask.needsUpdate = true;
  }

  /** Replaces the planned or doomed road shown as a ghost on the ground; an empty list clears it. */
  showRoadPreview(tiles: readonly RoadPreviewTile[]): void {
    for (let index = 0; index < this.roadBytes.length; index += 4) {
      this.roadBytes[index + 2] = 0;
      this.roadBytes[index + 3] = 0;
    }
    for (const preview of tiles) {
      this.writeByte(this.roadBytes, preview.tile, 2, previewCodes[preview.verdict]);
      this.writeByte(this.roadBytes, preview.tile, 3, edgeBits(preview.edges));
    }
    this.roadMask.needsUpdate = true;
  }

  /** Contour lines, height tinting and red hatching on faces too steep for track, for planning routes. */
  showHeightGuide(isShown: boolean): void {
    this.targetHeightGuide = isShown ? 1 : 0;
  }

  advance(deltaSeconds: number, elapsedSeconds: number): void {
    const step = Math.min(1, deltaSeconds * overlayFadeRate);
    this.uniforms.overlayStrength.value += (this.targetStrength - this.uniforms.overlayStrength.value) * step;
    this.uniforms.heightGuideStrength.value += (this.targetHeightGuide - this.uniforms.heightGuideStrength.value) * step;
    this.uniforms.overlayTime.value = elapsedSeconds;
  }

  dispose(): void {
    this.tileMask.dispose();
    this.roadMask.dispose();
  }

  private writeByte(bytes: Uint8Array, tile: TileCoordinate, channel: number, value: number): void {
    if (tile.column < 0 || tile.row < 0 || tile.column >= this.mapWidthTiles || tile.row >= this.mapHeightTiles) {
      return;
    }
    bytes[(tile.row * this.mapWidthTiles + tile.column) * 4 + channel] = value;
  }
}

function createMaskTexture(bytes: Uint8Array, widthTiles: number, heightTiles: number): DataTexture {
  const texture = new DataTexture(bytes, widthTiles, heightTiles, RGBAFormat, UnsignedByteType);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

function edgeBits(edges: RoadEdges): number {
  return (edges.north ? 1 : 0) | (edges.east ? 2 : 0) | (edges.south ? 4 : 0) | (edges.west ? 8 : 0);
}
