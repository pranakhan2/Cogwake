// The harbour: a stone quay on the shore with a timber pier running out
// over the water (towards +z, the model's front), a harbour master's office
// under a patina dome, iron bollards, cargo waiting to load and a steam crane
// that slews its load out over the water while ships are worked.

import { Group } from 'three';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { createGameModel } from '../assembly/createGameModel';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { SwingingPart } from '../animation/SwingingPart';
import type { GameModel } from '../GameModel';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from '../parts/bevelledBox';
import { createColumnGeometry, createDomeGeometry, createRodGeometry } from '../parts/basicSolids';
import { addBarrel, addCrate } from '../parts/cargo';
import { addCrane } from '../parts/crane';
import { addDoor } from '../parts/door';
import { addGasLamp } from '../parts/gasLamp';
import { addPorthole } from '../parts/porthole';
import { createFlag } from '../parts/flag';

const quayHeight = 0.07;
const quayBackZ = -0.45;
const quayFrontZ = 0.02;
const deckHeight = 0.06;
const pierEndZ = 0.45;
const pierWidth = 0.34;
const pierCentreX = 0.14;

export function createHarbourModel(): GameModel {
  const harbour = new ModelAssembly({ groundShadeHeight: 0.1, seed: 9 });
  addStoneQuay(harbour);
  addTimberPier(harbour);
  const flagMastTop = addHarbourOffice(harbour);
  addBollards(harbour);
  addCrate(harbour, [-0.12, quayHeight, -0.02], 0.09, 0.2);
  addCrate(harbour, [-0.22, quayHeight, 0.0], 0.08, -0.4, palette.timber);
  addCrate(harbour, [-0.16, quayHeight + 0.09, -0.01], 0.07, 0.9);
  addBarrel(harbour, [0.4, quayHeight, -0.36], 0.1);
  addBarrel(harbour, [0.4, quayHeight, -0.24], 0.1);
  addGasLamp(harbour, [-0.38, quayHeight, -0.02], 0.24);
  addBeacon(harbour);

  const crane = addCrane(harbour, { at: [0.3, quayHeight, -0.1], pedestalHeight: 0.2, reach: 0.28, jibRise: 0.32 });
  // At rest the jib points out over the pier; working, it slews back and forth to the quay.
  crane.slewingPart.rotation.y = -0.35;

  const object = new Group();
  object.name = 'harbour';
  object.add(harbour.buildGroup('harbour quay'), crane.slewingPart, createFlag({ mastTop: flagMastTop, width: 0.11, height: 0.065 }));
  return createGameModel({ object, animators: [new SwingingPart(crane.slewingPart, 'y', 0.6, 7)], spinUpRate: 0.8 });
}

function addStoneQuay(harbour: ModelAssembly): void {
  const depth = quayFrontZ - quayBackZ;
  const quay = createBevelledBoxGeometry({ width: 0.9, height: quayHeight + 0.2, depth }, 0.015);
  harbour.add(placed(quay, { at: [0, -0.2, (quayBackZ + quayFrontZ) / 2] }), palette.stoneLight);
  const kerb = createBevelledBoxGeometry({ width: 0.9, height: 0.025, depth: 0.04 }, 0.008);
  harbour.add(placed(kerb, { at: [0, quayHeight - 0.005, quayFrontZ - 0.02] }), palette.stoneDark);
}

function addTimberPier(harbour: ModelAssembly): void {
  const deckLength = pierEndZ - quayFrontZ + 0.02;
  const plankCount = 9;
  for (let plank = 0; plank < plankCount; plank += 1) {
    const z = quayFrontZ + (deckLength * (plank + 0.5)) / plankCount;
    const board = createBevelledBoxGeometry({ width: pierWidth, height: 0.02, depth: deckLength / plankCount - 0.006 }, 0.004);
    const shade = plank % 3 === 0 ? palette.timberLight : palette.timber;
    harbour.add(placed(board, { at: [pierCentreX, deckHeight - 0.02, z] }), shade);
  }
  for (const side of [-1, 1]) {
    for (const z of [0.16, 0.3, 0.43]) {
      const pile = createColumnGeometry(0.02, 0.26, 0.02, 6);
      harbour.add(placed(pile, { at: [pierCentreX + side * (pierWidth / 2 - 0.015), -0.2, z] }), palette.timberDark);
    }
    const stringer = createBevelledBoxGeometry({ width: 0.025, height: 0.03, depth: deckLength }, 0.005);
    harbour.add(placed(stringer, { at: [pierCentreX + side * (pierWidth / 2 - 0.012), deckHeight - 0.05, quayFrontZ + deckLength / 2] }), palette.timberDark);
  }
}

/** Returns the top of the flagpole on the dome. */
function addHarbourOffice(harbour: ModelAssembly): Vec3 {
  const centreX = -0.2;
  const centreZ = -0.25;
  const size = 0.3;
  const wallHeight = 0.26;
  const wallsBase = quayHeight;
  harbour.add(placed(createBevelledBoxGeometry({ width: size, height: wallHeight, depth: size }, 0.014), { at: [centreX, wallsBase, centreZ] }), palette.cream);
  harbour.add(placed(createBevelledBoxGeometry({ width: size + 0.03, height: 0.03, depth: size + 0.03 }, 0.008), { at: [centreX, wallsBase + wallHeight, centreZ] }), palette.brass, 'metal');
  harbour.add(placed(createColumnGeometry(size * 0.5, 0.04, size * 0.46, 10), { at: [centreX, wallsBase + wallHeight + 0.03, centreZ] }), palette.cream);
  harbour.add(placed(createDomeGeometry(size * 0.46, 10, 3), { at: [centreX, wallsBase + wallHeight + 0.07, centreZ] }), palette.patinaTeal, 'metal');
  const domeTop = wallsBase + wallHeight + 0.07 + size * 0.46;
  harbour.add(placed(createColumnGeometry(0.02, 0.03, 0.012, 6), { at: [centreX, domeTop - 0.01, centreZ] }), palette.brass, 'metal');
  harbour.add(createRodGeometry([centreX, domeTop, centreZ], [centreX, domeTop + 0.2, centreZ], 0.005, 4), palette.ironDark);

  const frontZ = centreZ + size / 2;
  addDoor(harbour, { at: [centreX - 0.06, wallsBase, frontZ], facing: 'front', width: 0.075, height: 0.16, colour: palette.patinaTeal });
  addPorthole(harbour, { at: [centreX + 0.07, wallsBase + 0.14, frontZ], facing: 'front', radius: 0.04, hasRivets: true });
  addPorthole(harbour, { at: [centreX - size / 2, wallsBase + 0.14, centreZ], facing: 'left', radius: 0.04, hasRivets: true });
  addPorthole(harbour, { at: [centreX + size / 2, wallsBase + 0.14, centreZ], facing: 'right', radius: 0.04, hasRivets: true });
  return [centreX, domeTop + 0.2, centreZ];
}

function addBollards(harbour: ModelAssembly): void {
  for (const [x, y, z] of [
    [pierCentreX - pierWidth / 2 + 0.03, deckHeight, 0.4],
    [pierCentreX + pierWidth / 2 - 0.03, deckHeight, 0.4],
    [pierCentreX + pierWidth / 2 - 0.03, deckHeight, 0.15],
  ] as const) {
    harbour.add(placed(createColumnGeometry(0.018, 0.04, 0.014, 8), { at: [x, y, z] }), palette.ironDark);
    harbour.add(placed(createColumnGeometry(0.024, 0.012, 0.024, 8), { at: [x, y + 0.035, z] }), palette.ironDark);
  }
}

/** A little lighthouse beacon at the end of the pier, so the harbour reads from afar. */
function addBeacon(harbour: ModelAssembly): void {
  const x = pierCentreX - pierWidth / 2 + 0.06;
  const z = pierEndZ - 0.06;
  const bandHeight = 0.07;
  for (let band = 0; band < 4; band += 1) {
    const bottomRadius = 0.055 - band * 0.006;
    const colour = band % 2 === 0 ? palette.cream : palette.roofRed;
    harbour.add(placed(createColumnGeometry(bottomRadius, bandHeight, bottomRadius - 0.006, 10), { at: [x, deckHeight + band * bandHeight, z] }), colour);
  }
  const lanternBase = deckHeight + bandHeight * 4;
  harbour.add(placed(createColumnGeometry(0.05, 0.015, 0.05, 10), { at: [x, lanternBase, z] }), palette.brass, 'metal');
  harbour.add(placed(createColumnGeometry(0.03, 0.05, 0.03, 8), { at: [x, lanternBase + 0.015, z] }), palette.gaslight, 'gaslight');
  harbour.add(placed(createColumnGeometry(0.045, 0.04, 0.004, 8), { at: [x, lanternBase + 0.065, z] }), palette.patinaTeal, 'metal');
}
