// Rows of ripening wheat on ridged soil, for the farm's field and the crop
// patch scenery.

import { ConeGeometry } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { mixOf } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { createSeededRandom } from '../assembly/seededRandom';
import { palette } from '../materials';
import { createBevelledBoxGeometry } from './bevelledBox';

export interface CropRowsOptions {
  /** Centre of the field on the ground. */
  readonly at: Vec3;
  /** Length of each row, along x. */
  readonly rowLength: number;
  /** Total depth of the field across the rows, along z. */
  readonly depth: number;
  readonly rowCount: number;
  readonly tuftsPerRow: number;
  readonly seed: number;
}

export function addCropRows(assembly: ModelAssembly, field: CropRowsOptions): void {
  const random = createSeededRandom(field.seed);
  const [centreX, y, centreZ] = field.at;
  const rowSpacing = field.depth / field.rowCount;
  for (let row = 0; row < field.rowCount; row += 1) {
    const rowZ = centreZ - field.depth / 2 + rowSpacing * (row + 0.5);
    const ridge = createBevelledBoxGeometry({ width: field.rowLength, height: 0.025, depth: rowSpacing * 0.75 }, 0.01);
    assembly.add(placed(ridge, { at: [centreX, y - 0.005, rowZ] }), palette.soil);
    for (let tuft = 0; tuft < field.tuftsPerRow; tuft += 1) {
      const tuftX = centreX - field.rowLength / 2 + (field.rowLength * (tuft + 0.5)) / field.tuftsPerRow + random.around(0.008);
      const height = random.between(0.07, 0.1);
      const ripeness = random.between(0, 0.35);
      addWheatTuft(assembly, [tuftX, y + 0.015, rowZ + random.around(0.01)], height, rowSpacing * 0.32, mixOf(palette.wheat, palette.foliageLight, ripeness), random.next());
    }
  }
}

const stalksPerTuft = 3;

/** A tuft of wheat: a few slim stalks leaning apart, so it reads as a clump of grain from above. */
function addWheatTuft(assembly: ModelAssembly, at: Vec3, height: number, radius: number, colour: typeof palette.wheat, lean: number): void {
  for (let stalk = 0; stalk < stalksPerTuft; stalk += 1) {
    const around = lean * 6 + (stalk / stalksPerTuft) * Math.PI * 2;
    const stalkHeight = height * (0.8 + 0.2 * ((stalk + 1) % 2));
    const cone = new ConeGeometry(radius * 0.45, stalkHeight, 4);
    cone.translate(0, stalkHeight / 2, 0);
    cone.rotateX(0.28);
    cone.rotateY(around);
    assembly.add(placed(cone, { at }), stalk === 0 ? colour : mixOf(colour, palette.hay, 0.4));
  }
}
