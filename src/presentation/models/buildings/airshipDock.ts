// The airship dock: a brick goods shed carrying a high timber deck on steel
// legs, where the airship comes down. Brass rails run round the deck, lamps
// mark its corners for the pilot, a windsock shows the breeze, and a winch
// turns to haul the mooring line in. Nothing on the deck stands high enough
// to touch an airship swinging round over it.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import { SpinningPart } from '../animation/SpinningPart';
import { SwingingPart } from '../animation/SwingingPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createColumnGeometry, createDiscGeometry, createRodGeometry } from '../parts/basicSolids';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { addBarrel, addCrate } from '../parts/cargo';
import { addDoor } from '../parts/door';
import { addFoundation } from '../parts/foundation';
import { addGaslitWindow } from '../parts/gaslitWindow';

const deckWidth = 0.86;
const deckTop = 0.72;
/** Where an airship's keel rests, above the ground the dock stands on. */
export const airshipDeckHeight = deckTop + 0.05;
const plinthHeight = 0.06;
const shed = { width: 0.56, height: 0.36, depth: 0.42 };
const legReach = deckWidth / 2 - 0.05;
const railHeight = 0.07;

export function createAirshipDockModel(): GameModel {
  const dock = new ModelAssembly({ groundShadeHeight: 0.14, seed: 511 });
  addShed(dock);
  addLegs(dock);
  addDeck(dock);
  addCrate(dock, [0.26, plinthHeight, 0.3], 0.1, 0.4);
  addCrate(dock, [0.17, plinthHeight, 0.36], 0.08, -0.2, palette.timber);
  addBarrel(dock, [-0.27, plinthHeight, 0.32], 0.1);
  const winch = createWinch();
  const windsock = createWindsock();
  const object = new Group();
  object.name = 'airship dock';
  object.add(dock.buildGroup('airship dock body'), winch, windsock);
  return createGameModel({ object, animators: [new SpinningPart(winch, 'x', 0.9), new SwingingPart(windsock, 'y', 0.35, 9)] });
}

function addShed(dock: ModelAssembly): void {
  addFoundation(dock, { width: deckWidth, depth: deckWidth, height: plinthHeight });
  dock.add(placed(createBevelledBoxGeometry(shed, 0.012), { at: [0, plinthHeight, -0.08] }), palette.brick);
  dock.add(placed(createBevelledBoxGeometry({ width: shed.width + 0.04, height: 0.025, depth: shed.depth + 0.04 }, 0.006), { at: [0, plinthHeight + shed.height, -0.08] }), palette.cream);
  const front = shed.depth / 2 - 0.08;
  addDoor(dock, { at: [0, plinthHeight, front], facing: 'front', width: 0.18, height: 0.24, colour: palette.patinaTeal });
  for (const x of [-0.19, 0.19]) {
    addGaslitWindow(dock, { at: [x, plinthHeight + 0.2, front], facing: 'front', width: 0.08, height: 0.1, frameColour: palette.brass });
  }
}

/** Four steel legs, crossed with bracing on every side. */
function addLegs(dock: ModelAssembly): void {
  const top = deckTop - 0.05;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  corners.forEach(([x, z], index) => {
    dock.add(placed(createBevelledBoxGeometry({ width: 0.045, height: top - plinthHeight, depth: 0.045 }, 0.006), { at: [x * legReach, plinthHeight, z * legReach] }), palette.steelBlue, 'metal');
    const [nextX, nextZ] = corners[(index + 1) % corners.length] ?? [x, z];
    const braceFoot = plinthHeight + shed.height + 0.03;
    dock.add(createRodGeometry([x * legReach, braceFoot, z * legReach], [nextX * legReach, top, nextZ * legReach], 0.009, 4), palette.steelBlue, 'metal');
    dock.add(createRodGeometry([nextX * legReach, braceFoot, nextZ * legReach], [x * legReach, top, z * legReach], 0.009, 4), palette.steelBlue, 'metal');
  });
}

function addDeck(dock: ModelAssembly): void {
  dock.add(placed(createBevelledBoxGeometry({ width: deckWidth, height: 0.03, depth: deckWidth }, 0.006), { at: [0, deckTop - 0.05, 0] }), palette.ironDark);
  const planks = 9;
  for (let plank = 0; plank < planks; plank += 1) {
    const z = -deckWidth / 2 + (deckWidth * (plank + 0.5)) / planks;
    const board = createBevelledBoxGeometry({ width: deckWidth, height: 0.02, depth: deckWidth / planks - 0.006 }, 0.004);
    dock.add(placed(board, { at: [0, deckTop - 0.02, z] }), plank % 3 === 0 ? palette.timberLight : palette.timber);
  }
  // Rails on the two sides; the ends are open for loading.
  const edge = deckWidth / 2 - 0.02;
  for (const side of [-1, 1]) {
    dock.add(createRodGeometry([side * edge, deckTop + railHeight, -edge], [side * edge, deckTop + railHeight, edge], 0.008, 5), palette.brass, 'metal');
    for (const z of [-edge, -edge / 3, edge / 3, edge]) {
      dock.add(createRodGeometry([side * edge, deckTop, z], [side * edge, deckTop + railHeight, z], 0.007, 4), palette.brass, 'metal');
    }
    for (const z of [-edge, edge]) {
      dock.add(placed(createColumnGeometry(0.02, 0.04, 0.02, 8), { at: [side * edge, deckTop + railHeight, z] }), palette.gaslight, 'gaslight');
      dock.add(placed(createColumnGeometry(0.026, 0.018, 0.006, 8), { at: [side * edge, deckTop + railHeight + 0.04, z] }), palette.patinaTeal, 'metal');
    }
  }
}

/** A drum of mooring line at the back of the deck, turning about its axle. */
function createWinch(): Group {
  const parts = new ModelAssembly({ seed: 512 });
  parts.add(placed(createDiscGeometry(0.03, 0.14, 10), { at: [0, 0, 0], turn: [0, Math.PI / 2, 0] }), palette.hay);
  for (const x of [-0.08, 0.08]) {
    parts.add(placed(createDiscGeometry(0.045, 0.012, 8), { at: [x, 0, 0], turn: [0, Math.PI / 2, 0] }), palette.brass, 'metal');
  }
  const winch = parts.buildGroup('winch');
  winch.position.set(0, deckTop - 0.14, legReach);
  return winch;
}

/** Red and white, on a short pole leaning out from a corner, clear of the airship. */
function createWindsock(): Group {
  const parts = new ModelAssembly({ seed: 513 });
  const bands = 4;
  for (let band = 0; band < bands; band += 1) {
    const cone = createColumnGeometry(0.036 - band * 0.005, 0.05, 0.031 - band * 0.005, 8);
    parts.add(placed(cone, { at: [0, -band * 0.012, band * 0.049], turn: [Math.PI / 2 + 0.2, 0, 0] }), band % 2 === 0 ? palette.roofRed : palette.cream);
  }
  parts.add(createRodGeometry([0, -0.22, 0], [0, 0.03, 0], 0.007, 4), palette.ironDark);
  const windsock = parts.buildGroup('windsock');
  windsock.position.set(-deckWidth / 2 - 0.02, deckTop + 0.02, deckWidth / 2);
  return windsock;
}
