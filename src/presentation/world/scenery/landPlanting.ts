// Gives the scenery on worked land its part in showing the stock (see
// landScenery): numbers the trees on a forest tile and sets a stump beside
// each, gives each boulder or ore outcrop the share at which it is cut away
// and a cut face to leave behind, and marks crop fields. Scenery on other
// ground is left as it is.

import type { TerrainKind } from '../../../game-data';
import type { LandPart } from './landScenery';
import { isOutcrop, type SceneryItem } from './sceneryKinds';

/** An item as scattered, before it is given its part on worked land. */
export type ScatteredItem = Omit<SceneryItem, 'landPart'>;

/** Boulders are cut away from this share of full down to none; the first goes as soon as work starts. */
const firstBoulderGoesAtShare = 1;
const lastBoulderGoneAtShare = 0.3;

export function withLandParts(terrain: TerrainKind, tileItems: readonly ScatteredItem[]): SceneryItem[] {
  switch (terrain) {
    case 'forest':
      return forestItems(tileItems);
    case 'rock':
    case 'ironOreDeposit':
    case 'coalSeam':
    case 'clayBed':
    case 'copperLode':
    case 'aetherVein':
      return stoneItems(tileItems);
    case 'fertileSoil':
      return tileItems.map((item) => ({ ...item, landPart: item.kind.category === 'crops' ? { role: 'field' } : null }));
    default:
      return tileItems.map((item) => ({ ...item, landPart: null }));
  }
}

function forestItems(tileItems: readonly ScatteredItem[]): SceneryItem[] {
  const items: SceneryItem[] = [];
  let slot = 0;
  for (const item of tileItems) {
    if (item.kind.category !== 'tree') {
      items.push({ ...item, landPart: null });
      continue;
    }
    items.push({ ...item, landPart: { role: 'tree', slot } });
    items.push({ ...item, kind: { category: 'stump' }, scale: 1, landPart: { role: 'stump', slot } });
    slot += 1;
  }
  return items;
}

function stoneItems(tileItems: readonly ScatteredItem[]): SceneryItem[] {
  const isStone = (item: ScatteredItem) => item.kind.category === 'rock' || isOutcrop(item.kind);
  const stoneCount = tileItems.filter(isStone).length;
  const items: SceneryItem[] = [];
  let rank = 0;
  for (const item of tileItems) {
    if (!isStone(item)) {
      items.push({ ...item, landPart: null });
      continue;
    }
    const threshold = boulderThreshold(rank, stoneCount);
    const boulder: LandPart = { role: 'boulder', threshold };
    items.push({ ...item, landPart: boulder });
    // Clay is dug out soft and leaves no squared face behind.
    if (item.kind.category !== 'clayOutcrop') {
      items.push({ ...item, kind: { category: 'cutStone' }, landPart: { role: 'cutFace', threshold } });
    }
    rank += 1;
  }
  return items;
}

/** Spreads the boulders' thresholds evenly, so they are cut away one after another. */
function boulderThreshold(rank: number, count: number): number {
  return firstBoulderGoesAtShare - ((firstBoulderGoesAtShare - lastBoulderGoneAtShare) * rank) / Math.max(1, count - 1);
}
