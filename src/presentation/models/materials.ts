// The shared palette and the handful of materials every model draws with.
// Models colour their parts with vertex colours from this palette, so whole
// buildings merge into one mesh per surface finish. See docs/ART_GUIDE.md.

import { Color, MeshStandardMaterial } from 'three';

/** The art guide's palette, plus a few supporting shades derived from it. */
export const palette = {
  brass: new Color('#c8a04a'),
  brassLight: new Color('#e6c878'),
  copper: new Color('#b5653a'),
  copperDark: new Color('#7d3f22'),
  patinaTeal: new Color('#4fa39a'),
  iron: new Color('#4a4f57'),
  ironDark: new Color('#2e3238'),
  timber: new Color('#8a5a34'),
  cream: new Color('#f1e4c6'),
  gaslight: new Color('#ffd27a'),
  seaDeep: new Color('#1f5f6b'),
  seaLight: new Color('#3f8f95'),
  grass: new Color('#7fa35a'),
  forest: new Color('#3f6b3c'),
  rock: new Color('#8c8679'),
  soil: new Color('#9a7446'),
  sand: new Color('#e3cf9b'),
  oreRust: new Color('#a34a2c'),
  coalBlack: new Color('#25262b'),
  steelBlue: new Color('#8fa3b5'),
  clay: new Color('#c08a63'),
  clayWet: new Color('#8a573d'),
  copperGreen: new Color('#3f9a80'),
  rustRock: new Color('#9a6048'),
  aether: new Color('#9fdcf2'),
  aetherDeep: new Color('#8b82dc'),

  // Supporting shades, mixed from the guide's colours.
  timberDark: new Color('#5e3b22'),
  timberLight: new Color('#b07c4c'),
  stoneLight: new Color('#b3ab9a'),
  stoneDark: new Color('#6b665c'),
  brick: new Color('#a0573a'),
  roofSlate: new Color('#56606b'),
  roofRed: new Color('#a4543a'),
  patinaLight: new Color('#7cc2b5'),
  foliageLight: new Color('#6f9a4c'),
  foliageDark: new Color('#2f5530'),
  wheat: new Color('#d9b45a'),
  hay: new Color('#d8bb6a'),
  barkPale: new Color('#ddd6c6'),
  clothBlue: new Color('#3e5a78'),
  clothGreen: new Color('#4d6b4a'),
  skin: new Color('#e8b48e'),
  smokeLight: new Color('#f2efe8'),
  smokeDark: new Color('#6e6a66'),
  fishSilver: new Color('#9fb7bd'),
  steamWhite: new Color('#ffffff'),
  furnaceOrange: new Color('#ff6a1f'),
} as const;

export type PaletteColourName = keyof typeof palette;

/** Plaster, timber, stone, cloth and foliage: soft and non-metallic. */
export const matteMaterial = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.82,
  metalness: 0,
  flatShading: true,
});

/**
 * Brass, copper and iron. Only gently metallic so they still read warmly
 * when the scene has no environment map; with one they gain soft reflections.
 */
export const metalMaterial = new MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.38,
  metalness: 0.55,
  flatShading: true,
});

/** Gaslit windows and lamps. Emissive, so they glow at dusk. */
export const gaslightMaterial = new MeshStandardMaterial({
  color: palette.gaslight,
  emissive: palette.gaslight,
  emissiveIntensity: 0.9,
  roughness: 0.5,
  flatShading: true,
});

/** Smoke and steam puffs. Instances tint it with their own colour. */
export const smokeMaterial = new MeshStandardMaterial({
  color: palette.steamWhite,
  roughness: 1,
  metalness: 0,
  transparent: true,
  opacity: 0.82,
  depthWrite: false,
  flatShading: true,
});

const daytimeGaslightIntensity = 0.9;

/**
 * Lets the world brighten every gaslit window as evening falls.
 * A strength of 1 is the daytime glow; around 2.5 reads as full night.
 */
export function setWindowGlowStrength(strength: number): void {
  gaslightMaterial.emissiveIntensity = daytimeGaslightIntensity * strength;
}
