// Timber scaffolding around a building going up: weathered poles on stone
// pads, a ledger at every deck, pale plank decks along the front and sides
// for the builders to stand on, braces up the sides, a guard rail round the
// top, a ladder, and a little brass-wheeled hoist at the top corner. It is
// kept light so the building can be watched growing inside it. Built once for its frame and merged into a single
// geometry; the site reveals it from the ground up as it "rises".

import type { BufferGeometry } from 'three';
import { ModelAssembly, mixOf, shadeOf } from '../assembly/ModelAssembly';
import { placed, quarterTurn, type Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createRingGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import type { ScaffoldFrame } from './scaffoldFrame';

const poleRadius = 0.0075;
const ledgerRadius = 0.0045;
const braceRadius = 0.004;
/** Poles stand no further apart than this along a side. */
const widestBayTiles = 0.3;
const deckWidthTiles = 0.055;
const deckThicknessTiles = 0.009;
const guardRailAboveDeckTiles = 0.04;
const footingPadSizeTiles = 0.04;
/** Grey, weathered timber, so the scaffold stands apart from the buildings' warm roofs and walls. */
const poleColour = mixOf(palette.timber, palette.stoneDark, 0.45);
const ledgerColour = mixOf(palette.timberDark, palette.stoneDark, 0.35);
const plankColour = mixOf(palette.timberLight, palette.sand, 0.3);

export function createScaffoldGeometry(frame: ScaffoldFrame): BufferGeometry {
  const scaffold = new ModelAssembly({ seed: 61, facetShadeVariation: 0.06 });
  const poles = polePositions(frame);
  for (const [x, z] of poles) {
    scaffold.add(placed(createBevelledBoxGeometry({ width: footingPadSizeTiles, height: 0.03, depth: footingPadSizeTiles }, 0.006), { at: [x, -0.01, z] }), palette.stoneLight);
    scaffold.add(createRodGeometry([x, 0, z], [x, frame.height, z], poleRadius, 5), poleColour);
  }
  for (const deckHeight of frame.deckHeights) {
    addLedgersAround(scaffold, frame, deckHeight);
    addDecks(scaffold, frame, deckHeight);
  }
  const topDeck = frame.deckHeights[frame.deckHeights.length - 1] ?? frame.height;
  addLedgersAround(scaffold, frame, topDeck + guardRailAboveDeckTiles);
  addBraces(scaffold, frame);
  addLadder(scaffold, frame);
  addHoist(scaffold, frame);
  return scaffold.buildSingleMesh('scaffold').geometry;
}

/** Corner poles plus enough between them that no bay is wider than `widestBayTiles`. */
function polePositions(frame: ScaffoldFrame): [number, number][] {
  const alongX = evenlyBetween(frame.left, frame.right);
  const alongZ = evenlyBetween(frame.back, frame.front);
  const positions: [number, number][] = [];
  for (const x of alongX) {
    positions.push([x, frame.back], [x, frame.front]);
  }
  for (const z of alongZ.slice(1, -1)) {
    positions.push([frame.left, z], [frame.right, z]);
  }
  return positions;
}

function evenlyBetween(start: number, end: number): number[] {
  const bays = Math.max(1, Math.ceil((end - start) / widestBayTiles));
  return Array.from({ length: bays + 1 }, (_, index) => start + ((end - start) * index) / bays);
}

function addLedgersAround(scaffold: ModelAssembly, frame: ScaffoldFrame, height: number): void {
  const corners: Vec3[] = [
    [frame.left, height, frame.back],
    [frame.right, height, frame.back],
    [frame.right, height, frame.front],
    [frame.left, height, frame.front],
  ];
  corners.forEach((corner, index) => {
    const next = corners[(index + 1) % corners.length] ?? corner;
    scaffold.add(createRodGeometry(corner, next, ledgerRadius, 4), ledgerColour);
  });
}

/** Plank walkways along the front and both sides, where the camera sees the builders on them. */
function addDecks(scaffold: ModelAssembly, frame: ScaffoldFrame, height: number): void {
  const width = frame.right - frame.left;
  const depth = frame.front - frame.back;
  const plank = (size: { width: number; depth: number }, at: Vec3, shade: number) =>
    scaffold.add(placed(createBevelledBoxGeometry({ ...size, height: deckThicknessTiles }, 0), { at }), shadeOf(plankColour, shade));
  plank({ width: width + deckWidthTiles, depth: deckWidthTiles }, [(frame.left + frame.right) / 2, height - deckThicknessTiles, frame.front], 1);
  plank({ width: deckWidthTiles, depth }, [frame.left, height - deckThicknessTiles, (frame.back + frame.front) / 2], 0.93);
  plank({ width: deckWidthTiles, depth }, [frame.right, height - deckThicknessTiles, (frame.back + frame.front) / 2], 0.96);
}

/** A zigzag of braces up each side, so the frame reads as sturdy; front and back stay open to see the work. */
function addBraces(scaffold: ModelAssembly, frame: ScaffoldFrame): void {
  const levels = [0, ...frame.deckHeights];
  for (let level = 1; level < levels.length; level += 1) {
    const low = levels[level - 1] ?? 0;
    const high = levels[level] ?? frame.height;
    const leansForward = level % 2 === 0;
    const [fromZ, toZ] = leansForward ? [frame.back, frame.front] : [frame.front, frame.back];
    scaffold.add(createRodGeometry([frame.left, low, fromZ], [frame.left, high, toZ], braceRadius, 4), ledgerColour);
    scaffold.add(createRodGeometry([frame.right, low, toZ], [frame.right, high, fromZ], braceRadius, 4), ledgerColour);
  }
}

/** Up the front of the left side, to the top deck. */
function addLadder(scaffold: ModelAssembly, frame: ScaffoldFrame): void {
  const topDeck = frame.deckHeights[frame.deckHeights.length - 1] ?? frame.height;
  const x = frame.left - deckWidthTiles * 0.6;
  const z = frame.front - 0.07;
  const railGap = 0.022;
  for (const side of [-1, 1]) {
    scaffold.add(createRodGeometry([x, 0, z + side * railGap], [x, topDeck + 0.03, z + side * railGap], 0.004, 4), plankColour);
  }
  const rungSpacing = 0.032;
  for (let height = rungSpacing; height < topDeck; height += rungSpacing) {
    scaffold.add(createRodGeometry([x, height, z - railGap], [x, height, z + railGap], 0.003, 4), ledgerColour);
  }
}

/** A gin pole at the front right corner with a jib, a brass pulley and a rope down to a hanging crate. */
function addHoist(scaffold: ModelAssembly, frame: ScaffoldFrame): void {
  const foot: Vec3 = [frame.right, frame.height, frame.front];
  const top: Vec3 = [frame.right, frame.height + 0.12, frame.front];
  const jibEnd: Vec3 = [frame.right + 0.0, frame.height + 0.12, frame.front + 0.1];
  scaffold.add(createRodGeometry(foot, top, poleRadius * 0.9, 5), poleColour);
  scaffold.add(createRodGeometry(top, jibEnd, 0.005, 4), ledgerColour);
  scaffold.add(placed(createRingGeometry(0.014, 0.004, 10), { at: [jibEnd[0], jibEnd[1] - 0.012, jibEnd[2]], turn: [0, quarterTurn, 0] }), palette.brass);
  const crateHeight = frame.height * 0.55;
  scaffold.add(createRodGeometry([jibEnd[0], jibEnd[1] - 0.026, jibEnd[2]], [jibEnd[0], crateHeight + 0.03, jibEnd[2]], 0.0018, 3), palette.cream);
  scaffold.add(placed(createBevelledBoxGeometry({ width: 0.04, height: 0.03, depth: 0.04 }, 0.004), { at: [jibEnd[0], crateHeight, jibEnd[2]] }), palette.timberLight);
}
