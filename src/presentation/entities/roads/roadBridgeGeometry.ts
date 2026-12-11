// A timber road bridge, one tile at a time: a plank deck on cross-beams,
// carried on a trestle of tarred piles driven into the river bed, with a
// post-and-rail fence either side and brass caps on the end posts. Road
// bridges are straight and level (the rules make them so). While being
// built the piles go in first, then the beams, then the planks and rails.

import { Vector3 } from 'three';
import type { RoadEdges } from '../../world/GroundOverlay';
import { heightOfLevel } from '../../world/levelHeights';
import type { FlatMeshBuilder } from '../FlatMeshBuilder';
import { trackColours } from '../railway/trackDimensions';

/** Deck planks stand this far above the bank's ground so the road runs up onto them. */
export const roadBridgeDeckAboveGround = 0.05;
const deckHalfWidth = 0.19;
const deckThickness = 0.03;
const beamDepth = 0.035;
const capDepth = 0.04;
const plankLength = 0.07;
const pileThickness = 0.045;
const pileFootBelowBed = 0.1;
const railHeight = 0.09;
const railThickness = 0.018;
const postsPerTile = 3;
/** Build progress at which the beams, then the deck and fence, go up. */
const beamsFromFraction = 0.35;
const deckFromFraction = 0.65;

export interface RoadBridgeTile {
  readonly column: number;
  readonly row: number;
  readonly level: number;
  readonly edges: RoadEdges;
  readonly builtFraction: number;
}

export function roadBridgeDeckHeight(level: number): number {
  return heightOfLevel(level) + roadBridgeDeckAboveGround;
}

export function addRoadBridgeTile(builder: FlatMeshBuilder, tile: RoadBridgeTile, groundHeightAt: (x: number, z: number) => number): void {
  const runsAlongX = tile.edges.east || tile.edges.west;
  const along = runsAlongX ? new Vector3(1, 0, 0) : new Vector3(0, 0, 1);
  const across = runsAlongX ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
  const deckTop = roadBridgeDeckHeight(tile.level);
  const centre = new Vector3(tile.column, deckTop, tile.row);
  addTrestle(builder, centre, across, deckTop, groundHeightAt);
  if (tile.builtFraction < beamsFromFraction) {
    return;
  }
  for (const offset of [-deckHalfWidth + 0.03, deckHalfWidth - 0.03]) {
    const beamCentre = centre.clone().addScaledVector(across, offset).setY(deckTop - deckThickness - beamDepth / 2);
    builder.addBox(beamCentre, along, 1, beamDepth, beamDepth, trackColours.sleeperDark);
  }
  if (tile.builtFraction < deckFromFraction) {
    return;
  }
  addDeck(builder, centre, along, deckTop);
  addFence(builder, centre, along, across, deckTop);
}

/** A bent of three piles across the tile's middle, braced with a diagonal. */
function addTrestle(builder: FlatMeshBuilder, centre: Vector3, across: Vector3, deckTop: number, groundHeightAt: (x: number, z: number) => number): void {
  const capHeight = deckTop - deckThickness - beamDepth - capDepth / 2;
  const feet: Vector3[] = [];
  for (const offset of [-deckHalfWidth, 0, deckHalfWidth]) {
    const top = centre.clone().addScaledVector(across, offset).setY(capHeight);
    const foot = top.clone().setY(groundHeightAt(top.x, top.z) - pileFootBelowBed);
    builder.addBeam(foot, top, pileThickness, trackColours.sleeperDark);
    feet.push(foot);
  }
  builder.addBox(centre.clone().setY(capHeight), across, deckHalfWidth * 2 + 0.08, 0.05, capDepth, trackColours.sleeper);
  const [firstFoot] = feet;
  if (firstFoot !== undefined) {
    const braceFoot = firstFoot.clone().setY(Math.max(firstFoot.y + pileFootBelowBed, -0.05));
    const braceTop = centre.clone().addScaledVector(across, deckHalfWidth).setY(capHeight - 0.02);
    builder.addBeam(braceFoot, braceTop, 0.02, trackColours.sleeperDark);
  }
}

/** Planks laid across the road, alternating shades a little so the deck reads as boards. */
function addDeck(builder: FlatMeshBuilder, centre: Vector3, along: Vector3, deckTop: number): void {
  const plankCount = Math.round(1 / plankLength);
  for (let plank = 0; plank < plankCount; plank += 1) {
    const offset = -0.5 + (plank + 0.5) / plankCount;
    const plankCentre = centre.clone().addScaledVector(along, offset).setY(deckTop - deckThickness / 2);
    const colour = plank % 3 === 0 ? trackColours.sleeperDark : trackColours.sleeper;
    builder.addBox(plankCentre, along, 1 / plankCount - 0.006, deckHalfWidth * 2, deckThickness, colour);
  }
}

function addFence(builder: FlatMeshBuilder, centre: Vector3, along: Vector3, across: Vector3, deckTop: number): void {
  for (const side of [-1, 1]) {
    const edgeLine = centre.clone().addScaledVector(across, side * (deckHalfWidth - 0.01)).setY(deckTop);
    for (let post = 0; post < postsPerTile; post += 1) {
      const offset = -0.5 + (post + 0.5) / postsPerTile;
      const foot = edgeLine.clone().addScaledVector(along, offset);
      builder.addBox(foot.clone().setY(deckTop + railHeight / 2), along, railThickness, railThickness, railHeight + 0.01, trackColours.sleeperDark);
      builder.addBox(foot.clone().setY(deckTop + railHeight + 0.01), along, 0.022, 0.022, 0.012, trackColours.brass);
    }
    builder.addBox(edgeLine.clone().setY(deckTop + railHeight - railThickness), along, 1, railThickness, railThickness, trackColours.sleeper);
    builder.addBox(edgeLine.clone().setY(deckTop + railHeight * 0.45), along, 1, railThickness * 0.8, railThickness * 0.8, trackColours.sleeper);
  }
}
