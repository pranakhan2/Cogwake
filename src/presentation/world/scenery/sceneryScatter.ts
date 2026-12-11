// Where scenery stands: trees in forests (and the odd lone tree on grass),
// rocks on rock, outcrops on ore deposits and crops on fertile soil. Each
// tile's items are drawn from the game seed and the tile's position, so the
// same world always grows the same trees, scattered naturally but evenly.

import type { TerrainKind } from '../../../game-data';
import type { TileMap } from '../../../simulation';
import { cropPatchSize, rockVariants, type RockVariant, type TreeVariant } from '../../models';
import { hashToFraction } from '../seededNoise';

export type SceneryKind =
  | { readonly category: 'tree'; readonly variant: TreeVariant }
  | { readonly category: 'rock'; readonly variant: RockVariant }
  | { readonly category: 'oreOutcrop' }
  | { readonly category: 'crops' };

export interface SceneryItem {
  /** Names the instanced model this item uses, e.g. "tree:birch". */
  readonly modelKey: string;
  readonly kind: SceneryKind;
  /** Index of the tile the item stands on, row-major; used to clear it when the tile is built on. */
  readonly tileIndex: number;
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly turnRadians: number;
  /** In [0, 1): lower tiers leave out the items with the highest values. */
  readonly thinningRank: number;
}

/** Forest leans to conifers with broadleaves mixed in; weights sum to 1. */
const forestTreeMix: readonly (readonly [TreeVariant, number])[] = [
  ['tallConifer', 0.32],
  ['youngConifer', 0.2],
  ['roundBroadleaf', 0.24],
  ['tallBroadleaf', 0.14],
  ['birch', 0.1],
];
const loneTreeMix: readonly (readonly [TreeVariant, number])[] = [
  ['roundBroadleaf', 0.5],
  ['birch', 0.3],
  ['tallBroadleaf', 0.2],
];
const loneTreeChanceOnGrass = 0.07;
/** Items keep this far inside their tile so trees do not crowd buildings on neighbouring tiles. */
const tileInsetTiles = 0.12;

export function scatterScenery(map: TileMap, seed: number): SceneryItem[] {
  const items: SceneryItem[] = [];
  map.tiles.forEach((tile, tileIndex) => {
    const column = tileIndex % map.widthTiles;
    const row = Math.floor(tileIndex / map.widthTiles);
    const random = tileRandom(seed, column, row);
    for (const [slot, kind] of itemsForTerrain(tile.terrain, random).entries()) {
      items.push(placeItem(kind, tileIndex, column, row, slot, random));
    }
  });
  return items;
}

export function modelKeyOf(kind: SceneryKind): string {
  return kind.category === 'tree' || kind.category === 'rock' ? `${kind.category}:${kind.variant}` : kind.category;
}

/** A stream of repeatable fractions for one tile. */
function tileRandom(seed: number, column: number, row: number): () => number {
  let draw = 0;
  return () => {
    draw += 1;
    return hashToFraction(seed + 5003, column, row, draw);
  };
}

function itemsForTerrain(terrain: TerrainKind, random: () => number): SceneryKind[] {
  switch (terrain) {
    case 'forest':
      return repeat(3 + Math.floor(random() * 3), () => ({ category: 'tree', variant: pickWeighted(forestTreeMix, random()) }));
    case 'grass':
      return random() < loneTreeChanceOnGrass ? [{ category: 'tree', variant: pickWeighted(loneTreeMix, random()) }] : [];
    case 'rock':
      return repeat(2 + Math.floor(random() * 2), () => ({ category: 'rock', variant: pickRock(random()) }));
    case 'ironOreDeposit':
      return [{ category: 'oreOutcrop' }, ...(random() < 0.5 ? [{ category: 'rock', variant: pickRock(random()) } as const] : [])];
    case 'fertileSoil':
      // Four crop patches fill a tile, one in each quarter.
      return repeat(4, () => ({ category: 'crops' }));
    case 'shore':
    case 'ocean':
      return [];
  }
}

/**
 * Items share the tile out between the four quarters of a tile, then jitter
 * within their quarter, which spreads them evenly without looking planted.
 * Crop patches fill their quarter exactly and all four rows of a field run
 * the same way, as a ploughed field would.
 */
function placeItem(kind: SceneryKind, tileIndex: number, column: number, row: number, slot: number, random: () => number): SceneryItem {
  const isCrops = kind.category === 'crops';
  const quarter = isCrops ? slot : (slot + Math.floor(random() * 4)) % 4;
  const quarterOffset = isCrops ? cropPatchSize / 2 + 0.01 : 0.22;
  const jitterRange = isCrops ? 0.01 : 0.5 - quarterOffset - tileInsetTiles;
  const quarterTurn = Math.PI / 2;
  const fieldTurn = ((column * 7 + row * 3) % 2) * quarterTurn;
  return {
    modelKey: modelKeyOf(kind),
    kind,
    tileIndex,
    x: column + (quarter % 2 === 0 ? -quarterOffset : quarterOffset) + (random() * 2 - 1) * jitterRange,
    z: row + (quarter < 2 ? -quarterOffset : quarterOffset) + (random() * 2 - 1) * jitterRange,
    scale: isCrops ? 0.95 + random() * 0.08 : 0.75 + random() * 0.5,
    turnRadians: isCrops ? fieldTurn : random() * Math.PI * 2,
    thinningRank: random(),
  };
}

function pickWeighted<Choice>(choices: readonly (readonly [Choice, number])[], fraction: number): Choice {
  let remaining = fraction;
  for (const [choice, weight] of choices) {
    remaining -= weight;
    if (remaining < 0) {
      return choice;
    }
  }
  const [lastChoice] = choices[choices.length - 1] ?? [];
  if (lastChoice === undefined) {
    throw new Error('pickWeighted needs at least one choice');
  }
  return lastChoice;
}

function pickRock(fraction: number): RockVariant {
  return rockVariants[Math.floor(fraction * rockVariants.length)] ?? 'boulder';
}

function repeat<Item>(count: number, make: () => Item): Item[] {
  return Array.from({ length: count }, make);
}
