// How the trees on one forest tile follow its stock. Each tree slot has a
// height from 0 (felled: a stump) to 1 (full grown), and the heights add up
// to about the tile's share of full × its slot count. Felling takes whole
// trees, the tallest first, so a worked forest shows stumps among standing
// trees; growing back brings on every sapling and young tree together, so a
// cleared tile fills with saplings that grow up side by side. The trees
// therefore remember how they got here, and the same share can look like a
// thinned wood (on the way down) or a young one (on the way back up).

/** Felling stops once the wood left is within this many trees of what the share asks for, so it never overshoots by a whole tree. */
const fellingRoundingTrees = 0.5;
/** Growth is spread in rounds; a few are enough to top up every young tree. */
const growthRounds = 6;

/** Heights for a tile first seen at this share: the trees still standing are full grown, the rest felled. */
export function initialTreeHeights(slotCount: number, share: number): number[] {
  const standing = Math.round(clampShare(share) * slotCount);
  return Array.from({ length: slotCount }, (_, slot) => (slot < standing ? 1 : 0));
}

/** The heights after the tile's stock moved to `share`. */
export function treeHeightsAfter(heights: readonly number[], share: number): number[] {
  const wanted = clampShare(share) * heights.length;
  const total = heights.reduce((sum, height) => sum + height, 0);
  if (wanted < total) {
    return fellTrees(heights, total, wanted);
  }
  return growTrees(heights, wanted - total);
}

function fellTrees(heights: readonly number[], total: number, wanted: number): number[] {
  const next = [...heights];
  let remaining = total;
  const tallestFirst = next.map((height, slot) => ({ height, slot })).sort((first, second) => second.height - first.height || second.slot - first.slot);
  for (const { height, slot } of tallestFirst) {
    if (height <= 0 || remaining - height < wanted - fellingRoundingTrees) {
      continue;
    }
    next[slot] = 0;
    remaining -= height;
  }
  return next;
}

function growTrees(heights: readonly number[], deficit: number): number[] {
  const next = [...heights];
  let remaining = deficit;
  for (let round = 0; round < growthRounds && remaining > 1e-6; round += 1) {
    const growing = next.map((height, slot) => ({ height, slot })).filter(({ height }) => height < 1);
    if (growing.length === 0) {
      break;
    }
    const each = remaining / growing.length;
    for (const { height, slot } of growing) {
      const added = Math.min(each, 1 - height);
      next[slot] = height + added;
      remaining -= added;
    }
  }
  return next;
}

function clampShare(share: number): number {
  return Math.min(1, Math.max(0, share));
}
