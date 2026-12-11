// Markings painted onto the ground by the terrain's own shader: the tiles a
// chosen building may stand on, the tile under the pointer, candidate
// stations or harbours while laying a line, and a catchment ring. Painting
// them in the ground shader keeps them soft, on every bump, and free of
// flicker. The ground also gets fine per-pixel mottling here.

import { DataTexture, NearestFilter, RGBAFormat, UnsignedByteType, Vector2, Vector4 } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import type { TileCoordinate } from '../../simulation';
import { groundOverlayFragmentChunk, groundOverlayFragmentDeclarations } from './groundOverlayShader';

/** What the hovered tile marker says about the tile under the pointer. */
export type HoverVerdict = 'valid' | 'invalid' | 'neutral';

/** How quickly the tile highlights fade in and out, per second. */
const overlayFadeRate = 6;
const maximumMaskValue = 255;

export class GroundOverlay {
  private readonly tileMask: DataTexture;
  private readonly maskBytes: Uint8Array;
  private targetStrength = 0;
  private readonly uniforms = {
    overlayTileMask: { value: null as DataTexture | null },
    overlayMapSize: { value: new Vector2() },
    overlayStrength: { value: 0 },
    overlayTime: { value: 0 },
    /** xy: hovered tile; z: 1 if shown; w: 1 valid, 0 invalid, 0.5 neutral. */
    overlayHover: { value: new Vector4(0, 0, 0, 0.5) },
    /** xy: centre tile; z: radius in tiles; w: 1 if shown. */
    overlayCatchment: { value: new Vector4(0, 0, 0, 0) },
  };

  constructor(private readonly mapWidthTiles: number, private readonly mapHeightTiles: number) {
    this.maskBytes = new Uint8Array(mapWidthTiles * mapHeightTiles * 4);
    this.tileMask = new DataTexture(this.maskBytes, mapWidthTiles, mapHeightTiles, RGBAFormat, UnsignedByteType);
    this.tileMask.magFilter = NearestFilter;
    this.tileMask.minFilter = NearestFilter;
    this.tileMask.needsUpdate = true;
    this.uniforms.overlayTileMask.value = this.tileMask;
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
   * sites), `candidate` tiles a pulsing ring (stations or harbours a line can
   * reach). Pass empty arrays and call `hideTiles` to clear.
   */
  showTiles(highlighted: readonly TileCoordinate[], candidates: readonly TileCoordinate[]): void {
    this.maskBytes.fill(0);
    for (const tile of highlighted) {
      this.writeMask(tile, 0, maximumMaskValue);
    }
    for (const tile of candidates) {
      this.writeMask(tile, 1, maximumMaskValue);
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

  /** Draws the square (Chebyshev) catchment of a storehouse or station around `centre`. */
  showCatchment(centre: TileCoordinate | null, radiusTiles: number): void {
    this.uniforms.overlayCatchment.value.set(centre?.column ?? 0, centre?.row ?? 0, radiusTiles, centre === null ? 0 : 1);
  }

  advance(deltaSeconds: number, elapsedSeconds: number): void {
    const strength = this.uniforms.overlayStrength;
    const step = Math.min(1, deltaSeconds * overlayFadeRate);
    strength.value += (this.targetStrength - strength.value) * step;
    this.uniforms.overlayTime.value = elapsedSeconds;
  }

  dispose(): void {
    this.tileMask.dispose();
  }

  private writeMask(tile: TileCoordinate, channel: number, value: number): void {
    if (tile.column < 0 || tile.row < 0 || tile.column >= this.mapWidthTiles || tile.row >= this.mapHeightTiles) {
      return;
    }
    this.maskBytes[(tile.row * this.mapWidthTiles + tile.column) * 4 + channel] = value;
  }
}
