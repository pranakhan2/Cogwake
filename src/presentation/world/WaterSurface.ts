// The sea: one large flat surface at sea level (y = 0) reaching far past the
// map to the hazy horizon, drawn by a custom shader. A small texture baked
// from the ground field tells the shader how deep the water is everywhere,
// which drives the colour, the foam and the see-through shallows. The sea
// takes the sun's shadows, so a ship or a pier shades the water beside it.

import {
  DataTexture,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RedFormat,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  UnsignedByteType,
  Vector2,
} from 'three';
import { atmosphere } from './atmosphere';
import type { GroundField } from './GroundField';
import { sampleX, sampleZ } from './groundSampleGrid';
import { waterFragmentShader, waterVertexShader } from './waterShader';

/** Deeper than this, the water is fully opaque and its colour stops changing. */
const depthMapMaximum = 3;
/** Far enough that its edge is always lost in the haze. */
const seaSurfaceSizeTiles = 3000;
const maximumByte = 255;

export class WaterSurface {
  readonly mesh: Mesh;
  private readonly depthMap: DataTexture;
  private readonly material: ShaderMaterial;
  private readonly geometry: PlaneGeometry;

  constructor(field: GroundField, mapCentreX: number, mapCentreZ: number) {
    this.depthMap = bakeDepthMap(field);
    this.material = new ShaderMaterial({
      vertexShader: waterVertexShader,
      fragmentShader: waterFragmentShader,
      uniforms: UniformsUtils.merge([UniformsLib.fog, UniformsLib.lights, waterUniforms(field)]),
      transparent: true,
      depthWrite: false,
      fog: true,
      lights: true,
    });
    this.material.uniforms.depthMap = { value: this.depthMap };
    this.geometry = new PlaneGeometry(seaSurfaceSizeTiles, seaSurfaceSizeTiles);
    this.geometry.rotateX(-Math.PI / 2);
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.position.set(mapCentreX, 0, mapCentreZ);
    this.mesh.name = 'water';
    this.mesh.receiveShadow = true;
    // Drawn after the land and everything standing in the water, which it tints.
    this.mesh.renderOrder = 1;
  }

  advance(elapsedSeconds: number): void {
    const time = this.material.uniforms.time;
    if (time !== undefined) {
      time.value = elapsedSeconds;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.depthMap.dispose();
  }
}

function waterUniforms(field: GroundField): Record<string, { value: unknown }> {
  const { grid } = field;
  // Texel centres sit half a texel in from the texture's edges; line them up with the samples.
  const halfSampleTiles = 0.5 / grid.samplesPerTile;
  const originX = sampleX(grid, 0) - halfSampleTiles;
  const originZ = sampleZ(grid, 0) - halfSampleTiles;
  return {
    time: { value: 0 },
    towardsSun: { value: atmosphere.towardsSun },
    sunColour: { value: atmosphere.sunColour },
    skyZenithColour: { value: atmosphere.skyZenithColour },
    skyHorizonColour: { value: atmosphere.skyHorizonColour },
    shallowColour: { value: atmosphere.waterShallowColour },
    deepColour: { value: atmosphere.waterDeepColour },
    foamColour: { value: atmosphere.foamColour },
    depthMap: { value: null },
    depthMapOrigin: { value: new Vector2(originX, originZ) },
    depthMapExtent: { value: new Vector2(grid.columnCount / grid.samplesPerTile, grid.rowCount / grid.samplesPerTile) },
    depthMapMaximum: { value: depthMapMaximum },
  };
}

/** One texel per ground sample: water depth below sea level, scaled into a byte. */
function bakeDepthMap(field: GroundField): DataTexture {
  const bytes = new Uint8Array(field.heights.length);
  field.heights.forEach((height, index) => {
    const depthFraction = Math.min(Math.max(-height / depthMapMaximum, 0), 1);
    bytes[index] = Math.round(depthFraction * maximumByte);
  });
  const texture = new DataTexture(bytes, field.grid.columnCount, field.grid.rowCount, RedFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}
