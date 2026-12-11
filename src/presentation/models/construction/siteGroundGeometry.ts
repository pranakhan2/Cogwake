// The ground of a construction site: a levelled pad of cleared earth (on a
// slope it stands proud of the low side, as dug-in ground would), staked
// out with string lines, a sawhorse, and beside it the piles of planks and stone
// blocks the builders will use up. The piles are laid down item by item,
// bottom first, so the site can show fewer of them simply by drawing fewer
// vertices: the top items vanish first as the work goes on.

import type { BufferGeometry, Color } from 'three';
import { ModelAssembly, mixOf, shadeOf } from '../assembly/ModelAssembly';
import { placed, type Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import type { ScaffoldFrame } from './scaffoldFrame';

export interface SiteGroundGeometry {
  readonly geometry: BufferGeometry;
  /** Vertices of the cleared ground, stakes and sawhorse, which are always drawn. */
  readonly groundworksVertexCount: number;
  /** For each pile item, bottom first: the vertex count up to and including it. */
  readonly pileItemVertexEnds: readonly number[];
}

/** The cleared patch reaches this far beyond the scaffold. */
const clearedMarginTiles = 0.03;
const stakeHeightTiles = 0.075;
const stringHeightTiles = 0.05;
const clearedEarth = mixOf(palette.soil, palette.sand, 0.35);
const plankSize = { width: 0.19, height: 0.014, depth: 0.034 };
const stoneSize = 0.042;
/** Piles stay this close to the tile's front edge. */
const frontmostPileTiles = 0.5;

/** Counts the vertices each part adds, so pile items can be drawn or left out one at a time. */
class CountingAssembly {
  readonly assembly = new ModelAssembly({ seed: 29, facetShadeVariation: 0.05 });
  vertexCount = 0;

  add(geometry: BufferGeometry, colour: Color): void {
    this.vertexCount += geometry.index === null ? geometry.getAttribute('position').count : geometry.index.count;
    this.assembly.add(geometry, colour);
  }
}

/**
 * `levelHeight` is how far above the model's base the levelled pad's top
 * lies: the highest ground under the site, so no slope hides it.
 */
export function createSiteGroundGeometry(frame: ScaffoldFrame, levelHeight: number): SiteGroundGeometry {
  const site = new CountingAssembly();
  addClearedGround(site, frame, levelHeight);
  addSawhorse(site, [frame.left + 0.08, levelHeight, Math.min(frame.front + 0.07, frontmostPileTiles)]);
  const groundworksVertexCount = site.vertexCount;
  const pileItemVertexEnds = addMaterialPiles(site, frame, levelHeight);
  return { geometry: site.assembly.buildSingleMesh('construction site ground').geometry, groundworksVertexCount, pileItemVertexEnds };
}

function addClearedGround(site: CountingAssembly, frame: ScaffoldFrame, levelHeight: number): void {
  const left = frame.left - clearedMarginTiles;
  const right = frame.right + clearedMarginTiles;
  const back = frame.back - clearedMarginTiles;
  const front = frame.front + clearedMarginTiles;
  // Reaches well below the ground, so it meets the terrain on every side of a slope.
  const depthBelowBase = 0.06;
  const patch = createBevelledBoxGeometry({ width: right - left, height: levelHeight + depthBelowBase, depth: front - back }, 0.012);
  site.add(placed(patch, { at: [(left + right) / 2, -depthBelowBase, (back + front) / 2] }), clearedEarth);
  const stakeTop = levelHeight + stakeHeightTiles;
  const stringHeight = levelHeight + stringHeightTiles;
  const corners: Vec3[] = [[left, 0, back], [right, 0, back], [right, 0, front], [left, 0, front]];
  corners.forEach(([x, , z], index) => {
    site.add(createRodGeometry([x, levelHeight - 0.01, z], [x, stakeTop, z], 0.0055, 4), palette.timberLight);
    site.add(placed(createBevelledBoxGeometry({ width: 0.016, height: 0.012, depth: 0.016 }, 0), { at: [x, stakeTop - 0.004, z] }), palette.roofRed);
    const [nextX, , nextZ] = corners[(index + 1) % corners.length] ?? [x, 0, z];
    site.add(createRodGeometry([x, stringHeight, z], [nextX, stringHeight, nextZ], 0.0016, 3), palette.cream);
  });
}

function addSawhorse(site: CountingAssembly, [x, base, z]: Vec3): void {
  const height = base + 0.05;
  site.add(placed(createBevelledBoxGeometry({ width: 0.1, height: 0.012, depth: 0.016 }, 0), { at: [x, height, z] }), palette.timber);
  for (const end of [-1, 1]) {
    for (const side of [-1, 1]) {
      site.add(createRodGeometry([x + end * 0.035, height, z], [x + end * 0.045, base, z + side * 0.025], 0.004, 4), palette.timberDark);
    }
  }
  site.add(placed(createBevelledBoxGeometry({ width: 0.14, height: 0.01, depth: 0.03 }, 0), { at: [x + 0.01, height + 0.012, z], turn: [0, 0.2, 0] }), palette.timberLight);
}

/**
 * Planks stacked in crossing layers and stone blocks in a little pyramid,
 * by the front right corner. Items alternate between the two piles so both
 * shrink together. Returns each item's vertex end, bottom first.
 */
function addMaterialPiles(site: CountingAssembly, frame: ScaffoldFrame, levelHeight: number): number[] {
  const z = Math.min(frame.front + 0.075, frontmostPileTiles);
  const planksX = frame.right - 0.1;
  const stonesX = planksX - 0.18;
  const planks = plankPileItems([planksX, levelHeight, z]);
  const stones = stonePileItems([stonesX, levelHeight, z]);
  const ends: number[] = [];
  for (let index = 0; index < Math.max(planks.length, stones.length); index += 1) {
    for (const item of [planks[index], stones[index]]) {
      if (item !== undefined) {
        site.add(item.geometry, item.colour);
        ends.push(site.vertexCount);
      }
    }
  }
  return ends;
}

interface PileItem {
  readonly geometry: BufferGeometry;
  readonly colour: Color;
}

function plankPileItems([x, base, z]: Vec3): PileItem[] {
  const items: PileItem[] = [];
  const layers = 4;
  for (let layer = 0; layer < layers; layer += 1) {
    for (const side of [-1, 1]) {
      const geometry = createBevelledBoxGeometry(plankSize, 0);
      const at: Vec3 = [x + (layer % 2) * 0.006, base + layer * plankSize.height, z + side * (plankSize.depth / 2 + 0.002)];
      items.push({ geometry: placed(geometry, { at, turn: [0, (layer % 2 === 0 ? 1 : -1) * 0.04, 0] }), colour: shadeOf(palette.timberLight, 1 - layer * 0.03 + side * 0.03) });
    }
  }
  return items;
}

function stonePileItems([x, base, z]: Vec3): PileItem[] {
  const spots: Vec3[] = [
    [-0.023, 0, -0.022], [0.023, 0, -0.022], [-0.023, 0, 0.022], [0.023, 0, 0.022],
    [0, stoneSize, -0.012], [0.004, stoneSize, 0.026], [0.002, stoneSize * 2, 0.008],
  ];
  return spots.map(([offsetX, height, offsetZ], index) => ({
    geometry: placed(createBevelledBoxGeometry({ width: stoneSize, height: stoneSize * 0.92, depth: stoneSize }, 0.006), {
      at: [x + offsetX, base + height, z + offsetZ],
      turn: [0, index * 0.37, 0],
    }),
    colour: shadeOf(palette.stoneLight, 0.94 + (index % 3) * 0.04),
  }));
}
