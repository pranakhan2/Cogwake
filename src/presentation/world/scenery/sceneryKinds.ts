// The kinds of scenery the world scatters over its islands, and what each
// placed item records. Every kind with its variant names one instanced model.
// Stumps and cut stone stand in for felled trees and quarried boulders (see
// landScenery).

import type { CropVariant, PlantVariant, RockVariant, ShoreVariant, TreeVariant } from '../../models';
import type { LandPart } from './landScenery';

export type SceneryKind =
  | { readonly category: 'tree'; readonly variant: TreeVariant }
  | { readonly category: 'rock'; readonly variant: RockVariant }
  | { readonly category: 'oreOutcrop' }
  | { readonly category: 'coalOutcrop' }
  | { readonly category: 'clayOutcrop' }
  | { readonly category: 'copperOutcrop' }
  | { readonly category: 'aetherOutcrop' }
  | { readonly category: 'crops'; readonly variant: CropVariant }
  | { readonly category: 'plant'; readonly variant: PlantVariant }
  | { readonly category: 'shore'; readonly variant: ShoreVariant }
  | { readonly category: 'stump' }
  | { readonly category: 'cutStone' };

/** A brightness and warmth to tint one item by, so no two trees or fields are quite the same colour. */
export type SceneryTint = readonly [red: number, green: number, blue: number];

export interface SceneryItem {
  readonly kind: SceneryKind;
  /** Index of the tile the item stands on, row-major; used to clear it when the tile is built on. */
  readonly tileIndex: number;
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly turnRadians: number;
  readonly tint: SceneryTint;
  /** In [0, 1): lower tiers leave out the items with the highest values. */
  readonly thinningRank: number;
  /** How the item shows the stock of worked land (forest, rock, ore, fields); null for scenery that never changes. */
  readonly landPart: LandPart | null;
}

/** Names the instanced model an item uses, e.g. "tree:birch". */
export function modelKeyOf(kind: SceneryKind): string {
  return 'variant' in kind ? `${kind.category}:${kind.variant}` : kind.category;
}

/** Trees, rocks, ore and crops are part of the land's character; the rest is decoration, thinned first on weak devices. */
export function isDecoration(kind: SceneryKind): boolean {
  return kind.category === 'plant' || kind.category === 'shore';
}

/** Ore, coal, clay, copper or crystal at the surface: what a mine or pit digs. */
export function isOutcrop(kind: SceneryKind): boolean {
  return kind.category === 'oreOutcrop' || kind.category === 'coalOutcrop' || kind.category === 'clayOutcrop' || kind.category === 'copperOutcrop' || kind.category === 'aetherOutcrop';
}

/** Whether a kind is ever thinned at all: crops and ore show what the ground is good for, so they always stay. */
export function isThinnable(kind: SceneryKind): boolean {
  return kind.category !== 'crops' && !isOutcrop(kind);
}

/** Low, flat things whose shadows would cost more than they add. */
export function castsShadow(kind: SceneryKind): boolean {
  switch (kind.category) {
    case 'crops':
    case 'stump':
    case 'cutStone':
      return false;
    case 'plant':
      return kind.variant === 'roundBush' || kind.variant === 'floweringBush';
    case 'shore':
      return kind.variant === 'driftwood';
    default:
      return true;
  }
}

/** Trees and bushes, which would hide a doorway; grass, flowers and stones lie low. */
export function standsTall(kind: SceneryKind): boolean {
  return kind.category === 'tree' || (kind.category === 'plant' && (kind.variant === 'roundBush' || kind.variant === 'floweringBush'));
}
