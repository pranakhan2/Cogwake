// How each piece of scenery on worked land shows how much the land holds.
// Trees follow their slot's height (see forestGrowth) and leave a stump when
// felled; boulders and ore outcrops are cut down one by one as a quarry or
// mine works them, each leaving a square-cut face that weathers back into a
// boulder; crop fields grow short and pale as the soil tires. Everything
// changes size continuously with the tile's eased share, so nothing pops.

/** What part an item plays on its worked tile. */
export type LandPart =
  | { readonly role: 'tree'; readonly slot: number }
  | { readonly role: 'stump'; readonly slot: number }
  /** `threshold`: the share of full below which this boulder has been cut away. */
  | { readonly role: 'boulder'; readonly threshold: number }
  | { readonly role: 'cutFace'; readonly threshold: number }
  | { readonly role: 'field' };

/** What a worked tile looks like at the moment, eased towards its stock. */
export interface TileLook {
  /** The share of full being shown, from 0 to 1. */
  readonly share: number;
  /** Shown height of each tree slot, from 0 (felled) to 1 (full grown). */
  readonly treeHeights: readonly number[];
}

export interface LandShape {
  /** Multiplies the item's own size; 0 hides it. */
  readonly scale: number;
  /** Multiplies its height on top of `scale` (short, tired crops). */
  readonly heightScale: number;
  /** Multiplies its tint, channel by channel (saplings lighter, tired fields paler). */
  readonly tint: readonly [red: number, green: number, blue: number];
}

const unchanged: LandShape = { scale: 1, heightScale: 1, tint: [1, 1, 1] };
/** A sapling starts at this share of a grown tree's size. */
const saplingSize = 0.22;
/** Saplings are a fresher, lighter green than old trees. */
const saplingFreshness = 0.18;
/** A stump rots away as the tree in its slot grows past this height. */
const stumpGoneAtTreeHeight = 0.55;
/** A boulder is cut away over this much of the share, ending at its threshold. */
const cuttingSpanShare = 0.3;
/** Tired fields shrink to this height and fade this much towards bare earth. */
const tiredFieldHeight = 0.3;
const tiredFieldFade = 0.35;

export function landShapeOf(part: LandPart | null, look: TileLook | null): LandShape {
  if (part === null || look === null) {
    return unchanged;
  }
  switch (part.role) {
    case 'tree':
      return treeShape(look.treeHeights[part.slot] ?? 1);
    case 'stump':
      return { ...unchanged, scale: clampUnit(1 - (look.treeHeights[part.slot] ?? 1) / stumpGoneAtTreeHeight) };
    case 'boulder':
      return { ...unchanged, scale: Math.sqrt(standingShareOfBoulder(look.share, part.threshold)) };
    case 'cutFace':
      return { ...unchanged, scale: Math.sqrt(1 - standingShareOfBoulder(look.share, part.threshold)) };
    case 'field':
      return fieldShape(look.share);
  }
}

function treeShape(height: number): LandShape {
  if (height <= 0) {
    return { ...unchanged, scale: 0 };
  }
  const freshness = 1 + saplingFreshness * (1 - height);
  return { scale: saplingSize + (1 - saplingSize) * height, heightScale: 1, tint: [freshness * 0.97, freshness, freshness * 0.9] };
}

/** 1 while the boulder stands whole, falling to 0 as the share drops through the span ending at its threshold. */
function standingShareOfBoulder(share: number, threshold: number): number {
  return clampUnit((share - threshold + cuttingSpanShare) / cuttingSpanShare);
}

function fieldShape(share: number): LandShape {
  const tiredness = 1 - clampUnit(share);
  const fade = 1 - tiredFieldFade * tiredness;
  return { scale: 1, heightScale: tiredFieldHeight + (1 - tiredFieldHeight) * clampUnit(share), tint: [fade + 0.12 * tiredness, fade, fade * 0.92] };
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value));
}
