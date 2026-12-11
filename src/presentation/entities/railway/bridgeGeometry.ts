// A railway bridge over water, one tile at a time: a riveted iron
// through-truss either side of a timber deck, cross-braced overhead, with
// brass caps on the portal posts where it meets the bank, carried on a
// stone pier standing in the water at each tile and on stone abutments at
// the banks. Bridges are straight and level (the rules make them so), so
// each tile is one straight run. While being built, the piers rise first,
// then the ironwork, then the deck.

import { Vector3 } from 'three';
import type { TileCoordinate } from '../../../simulation';
import type { TileEdge } from '../../../simulation/railway';
import { neighbourAcross, type DrawnTrackPiece } from './drawnTrackPieces';
import { pointAlongRun, sidewaysOf, type RailPoint, type RailRun } from './railRuns';
import type { TrackBuilders, TrackBuildStage } from './trackBedGeometry';
import { ballastTopAboveFormation, trackColours } from './trackDimensions';

const deckHalfWidth = 0.22;
const deckThickness = 0.04;
const trussOffset = 0.25;
const trussHeight = 0.2;
const chordThickness = 0.026;
const memberThickness = 0.016;
const pierAlongTiles = 0.13;
const pierAcrossTiles = 0.36;
/** Piers stand this far into the river bed, so no gap shows where the bed dips. */
const pierFootBelowBed = 0.1;

export function addBridge(
  builders: TrackBuilders,
  piece: DrawnTrackPiece,
  run: RailRun,
  stage: TrackBuildStage,
  groundHeightAt: (x: number, z: number) => number,
  isBridgeAt: (tile: TileCoordinate) => boolean,
): void {
  if (stage === 'staked') {
    return;
  }
  addPier(builders, pointAlongRun(run, 0.5), groundHeightAt);
  for (const edge of piece.edges) {
    if (!isBridgeAt(neighbourAcross(piece.tile, edge))) {
      const atBank = edgePointOf(run, piece, edge);
      addAbutment(builders, atBank, groundHeightAt);
    }
  }
  if (stage === 'graded') {
    return;
  }
  addTrusses(builders, run, piece, isBridgeAt);
  if (stage !== 'ballasted') {
    addDeck(builders, run);
  }
}

/** Whichever end of the run lies on that edge of the tile. */
function edgePointOf(run: RailRun, piece: DrawnTrackPiece, edge: TileEdge): RailPoint {
  const first = run.points[0];
  const last = run.points[run.points.length - 1] ?? first;
  if (first === undefined || last === undefined) {
    return { x: piece.tile.column, z: piece.tile.row, headingX: 1, headingZ: 0, height: 0 };
  }
  const neighbour = neighbourAcross(piece.tile, edge);
  const distanceTo = (point: RailPoint) => Math.hypot(point.x - neighbour.column, point.z - neighbour.row);
  return distanceTo(first) < distanceTo(last) ? first : last;
}

function across(point: RailPoint, offset: number, height: number, along = 0): Vector3 {
  const sideways = sidewaysOf(point);
  return new Vector3(point.x + sideways.x * offset + point.headingX * along, height, point.z + sideways.z * offset + point.headingZ * along);
}

function addDeck(builders: TrackBuilders, run: RailRun): void {
  const start = run.points[0];
  const end = run.points[run.points.length - 1];
  if (start === undefined || end === undefined) {
    return;
  }
  const middle = pointAlongRun(run, 0.5);
  const deckTop = middle.height + ballastTopAboveFormation;
  const heading = new Vector3(middle.headingX, 0, middle.headingZ);
  builders.matte.addBox(across(middle, 0, deckTop - deckThickness / 2), heading, run.lengthTiles, deckHalfWidth * 2, deckThickness, trackColours.deck);
  // Planks laid across show as darker joints.
  for (let plank = 0; plank < 8; plank += 1) {
    const along = -0.5 + (plank + 0.5) / 8;
    builders.matte.addBox(across(middle, 0, deckTop + 0.001, along), new Vector3(-middle.headingZ, 0, middle.headingX), deckHalfWidth * 2 - 0.02, 0.012, 0.004, trackColours.sleeperDark);
  }
  for (const side of [-1, 1]) {
    builders.metal.addBox(across(middle, side * (deckHalfWidth - 0.04), deckTop - deckThickness - 0.03), heading, run.lengthTiles, 0.03, 0.06, trackColours.girder);
  }
}

/** Two lattice trusses beside the deck, braced across overhead at each end and in the middle. */
function addTrusses(builders: TrackBuilders, run: RailRun, piece: DrawnTrackPiece, isBridgeAt: (tile: TileCoordinate) => boolean): void {
  const middle = pointAlongRun(run, 0.5);
  const bottom = middle.height + ballastTopAboveFormation;
  const top = bottom + trussHeight;
  const halfLength = run.lengthTiles / 2;
  for (const side of [-1, 1]) {
    const at = (along: number, height: number) => across(middle, side * trussOffset, height, along);
    builders.metal.addBeam(at(-halfLength, bottom), at(halfLength, bottom), chordThickness, trackColours.girder);
    builders.metal.addBeam(at(-halfLength, top), at(halfLength, top), chordThickness, trackColours.girder);
    for (const along of [-halfLength, 0, halfLength]) {
      builders.metal.addBeam(at(along, bottom), at(along, top), memberThickness, trackColours.girderLight);
    }
    // Diagonals lean towards the middle, as in a Pratt truss.
    builders.metal.addBeam(at(-halfLength, top), at(0, bottom), memberThickness, trackColours.girderLight);
    builders.metal.addBeam(at(halfLength, top), at(0, bottom), memberThickness, trackColours.girderLight);
  }
  for (const along of [-halfLength, 0, halfLength]) {
    builders.metal.addBeam(across(middle, -trussOffset, top, along), across(middle, trussOffset, top, along), memberThickness, trackColours.girder);
  }
  for (const edge of piece.edges) {
    if (isBridgeAt(neighbourAcross(piece.tile, edge))) {
      continue;
    }
    const bankEnd = edgePointOf(run, piece, edge);
    for (const side of [-1, 1]) {
      const post = across(bankEnd, side * trussOffset, top + 0.02);
      builders.metal.addBox(post, new Vector3(bankEnd.headingX, 0, bankEnd.headingZ), 0.045, 0.045, 0.05, trackColours.brass);
    }
  }
}

function addPier(builders: TrackBuilders, middle: RailPoint, groundHeightAt: (x: number, z: number) => number): void {
  const deckUnderside = middle.height + ballastTopAboveFormation - deckThickness - 0.06;
  const bed = groundHeightAt(middle.x, middle.z) - pierFootBelowBed;
  const pierHeight = Math.max(deckUnderside - bed, 0.05);
  const heading = new Vector3(middle.headingX, 0, middle.headingZ);
  builders.matte.addBox(across(middle, 0, bed + pierHeight / 2), heading, pierAlongTiles, pierAcrossTiles, pierHeight, trackColours.stone);
  // A pointed cutwater either side parts the current.
  const sideways = sidewaysOf(middle);
  for (const side of [-1, 1]) {
    const nose = new Vector3(middle.x + sideways.x * side * (pierAcrossTiles / 2 + 0.05), bed, middle.z + sideways.z * side * (pierAcrossTiles / 2 + 0.05));
    const shoulderA = across(middle, side * pierAcrossTiles / 2, bed, -pierAlongTiles / 2);
    const shoulderB = across(middle, side * pierAcrossTiles / 2, bed, pierAlongTiles / 2);
    const lift = new Vector3(0, pierHeight - 0.02, 0);
    builders.matte.addQuad(shoulderA, nose, nose.clone().add(lift), shoulderA.clone().add(lift), trackColours.stoneDark);
    builders.matte.addQuad(nose, shoulderB, shoulderB.clone().add(lift), nose.clone().add(lift), trackColours.stoneDark);
    builders.matte.addTriangle(shoulderA.clone().add(lift), nose.clone().add(lift), shoulderB.clone().add(lift), trackColours.stone);
  }
  builders.matte.addBox(across(middle, 0, deckUnderside + 0.015), heading, pierAlongTiles + 0.04, pierAcrossTiles + 0.06, 0.03, trackColours.stoneDark);
}

function addAbutment(builders: TrackBuilders, atBank: RailPoint, groundHeightAt: (x: number, z: number) => number): void {
  const top = atBank.height + ballastTopAboveFormation - 0.005;
  const foot = Math.min(groundHeightAt(atBank.x, atBank.z), top) - 0.15;
  const heading = new Vector3(atBank.headingX, 0, atBank.headingZ);
  builders.matte.addBox(across(atBank, 0, (top + foot) / 2), heading, 0.16, 0.6, top - foot, trackColours.stone);
}
