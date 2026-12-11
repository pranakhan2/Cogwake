// A felled log: a bark-brown round with pale sawn ends, for log piles,
// log-cabin walls and sawbenches.

import { Vector3 } from 'three';
import type { ModelAssembly } from '../assembly/ModelAssembly';
import { placed } from '../assembly/placement';
import type { Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createDiscGeometry, createRodGeometry } from './basicSolids';

const logSides = 7;

export function addLog(assembly: ModelAssembly, from: Vec3, to: Vec3, radius: number): void {
  assembly.add(createRodGeometry(from, to, radius, logSides), palette.timberDark);
  const direction = new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  // Sawn ends face out along the log; a disc's own axis is z.
  const turnAboutY = Math.atan2(direction.x, direction.z);
  const turnAboutX = -Math.asin(direction.y);
  for (const end of [from, to]) {
    const sawnEnd = createDiscGeometry(radius * 0.86, 0.006, logSides);
    assembly.add(placed(sawnEnd, { at: end, turn: [turnAboutX, turnAboutY, 0] }), palette.sand);
  }
}

/** Logs piled in a pyramid, running along x, with the pile centred on `at`. */
export function addLogPile(assembly: ModelAssembly, at: Vec3, length: number, radius: number, bottomRowCount: number): void {
  const [x, y, z] = at;
  for (let row = 0; row < bottomRowCount; row += 1) {
    const logsInRow = bottomRowCount - row;
    for (let log = 0; log < logsInRow; log += 1) {
      const across = (log - (logsInRow - 1) / 2) * radius * 2;
      const height = y + radius + row * radius * 1.7;
      const wobble = ((log + row) % 2) * radius * 0.4;
      addLog(assembly, [x - length / 2 + wobble, height, z + across], [x + length / 2 + wobble, height, z + across], radius);
    }
  }
}
