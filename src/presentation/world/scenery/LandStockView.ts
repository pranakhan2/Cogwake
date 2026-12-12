// Keeps the scenery on worked land in step with what the land holds. Each
// frame it reads every worked tile's share of full, rounded to a visual
// step so nothing is redone for a sliver of growth; a tile whose step
// changed gets new targets (and its trees new heights, see forestGrowth),
// then eases towards them over a second or two. Only the items on tiles
// still easing are handed back to be placed again.

import { initialTreeHeights, treeHeightsAfter } from './forestGrowth';
import type { TileLook } from './landScenery';
import type { SceneryItem } from './sceneryKinds';

/** The share is shown in steps of this size. */
const visualStepShare = 1 / 20;
/** How fast the shown share and tree heights move towards their targets, per second. */
const shareEasingPerSecond = 0.35;
const treeHeightEasingPerSecond = 1.1;

interface WorkedTileView {
  readonly items: SceneryItem[];
  treeSlotCount: number;
  targetShare: number;
  shownShare: number;
  targetHeights: number[];
  shownHeights: number[];
  isEasing: boolean;
}

export class LandStockView {
  private readonly tiles = new Map<number, WorkedTileView>();
  private hasStarted = false;

  constructor(items: readonly SceneryItem[]) {
    for (const item of items) {
      if (item.landPart !== null) {
        this.tileFor(item.tileIndex).items.push(item);
      }
    }
    for (const tile of this.tiles.values()) {
      tile.treeSlotCount = tile.items.filter((item) => item.landPart?.role === 'tree').length;
      showAtOnce(tile, 1);
    }
  }

  /** How a worked tile looks right now; null for a tile with no worked-land scenery. */
  look(tileIndex: number): TileLook | null {
    const tile = this.tiles.get(tileIndex);
    return tile === undefined ? null : { share: tile.shownShare, treeHeights: tile.shownHeights };
  }

  /**
   * Reads each worked tile's share of full and eases the scenery towards it.
   * Returns the items whose look changed this frame. The first call shows
   * the land as it is at once, without easing, as when a game is loaded.
   */
  follow(shareOfTile: (tileIndex: number) => number, deltaSeconds: number): SceneryItem[] {
    const changed: SceneryItem[] = [];
    for (const [tileIndex, tile] of this.tiles) {
      const steppedShare = Math.round(shareOfTile(tileIndex) / visualStepShare) * visualStepShare;
      if (!this.hasStarted) {
        showAtOnce(tile, steppedShare);
        changed.push(...tile.items);
        continue;
      }
      if (steppedShare !== tile.targetShare) {
        tile.targetShare = steppedShare;
        tile.targetHeights = treeHeightsAfter(tile.targetHeights, steppedShare);
        tile.isEasing = true;
      }
      if (tile.isEasing) {
        tile.isEasing = easeTowardsTargets(tile, deltaSeconds);
        changed.push(...tile.items);
      }
    }
    this.hasStarted = true;
    return changed;
  }

  private tileFor(tileIndex: number): WorkedTileView {
    const existing = this.tiles.get(tileIndex);
    if (existing !== undefined) {
      return existing;
    }
    const created: WorkedTileView = { items: [], treeSlotCount: 0, targetShare: 1, shownShare: 1, targetHeights: [], shownHeights: [], isEasing: false };
    this.tiles.set(tileIndex, created);
    return created;
  }
}

function showAtOnce(tile: WorkedTileView, share: number): void {
  tile.targetShare = share;
  tile.shownShare = share;
  tile.targetHeights = initialTreeHeights(tile.treeSlotCount, share);
  tile.shownHeights = [...tile.targetHeights];
}

/** Moves the shown share and heights one frame towards their targets; returns whether any is still on its way. */
function easeTowardsTargets(tile: WorkedTileView, deltaSeconds: number): boolean {
  tile.shownShare = stepTowards(tile.shownShare, tile.targetShare, shareEasingPerSecond * deltaSeconds);
  tile.shownHeights = tile.shownHeights.map((height, slot) => stepTowards(height, tile.targetHeights[slot] ?? height, treeHeightEasingPerSecond * deltaSeconds));
  return tile.shownShare !== tile.targetShare || tile.shownHeights.some((height, slot) => height !== tile.targetHeights[slot]);
}

function stepTowards(current: number, target: number, largestStep: number): number {
  return Math.abs(target - current) <= largestStep ? target : current + Math.sign(target - current) * largestStep;
}
