// Collects coloured triangles into one geometry. Triangles are not shared,
// so each face gets its own flat normal: the crisp low-poly look of the
// track's ballast, sleepers and rails, in a single draw call.

import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';

export class FlatMeshBuilder {
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];

  /** Corners in counter-clockwise order seen from the side the face shows. */
  addQuad(first: Vector3, second: Vector3, third: Vector3, fourth: Vector3, colour: Color): void {
    this.addTriangle(first, second, third, colour);
    this.addTriangle(first, third, fourth, colour);
  }

  addTriangle(first: Vector3, second: Vector3, third: Vector3, colour: Color): void {
    for (const corner of [first, second, third]) {
      this.positions.push(corner.x, corner.y, corner.z);
      this.colours.push(colour.r, colour.g, colour.b);
    }
  }

  /**
   * A box centred at `centre`, `length` along `forward` (a horizontal unit
   * vector), `width` across it and `height` tall, with its top at `centre.y + height / 2`.
   * The bottom is left open: it rests on something.
   */
  addBox(centre: Vector3, forward: Vector3, length: number, width: number, height: number, colour: Color): void {
    const along = forward.clone().multiplyScalar(length / 2);
    const across = new Vector3(-forward.z, 0, forward.x).multiplyScalar(width / 2);
    const up = new Vector3(0, height / 2, 0);
    const corner = (alongSign: number, acrossSign: number, upSign: number) =>
      centre.clone().addScaledVector(along, alongSign).addScaledVector(across, acrossSign).addScaledVector(up, upSign);
    const top = [corner(-1, -1, 1), corner(-1, 1, 1), corner(1, 1, 1), corner(1, -1, 1)] as const;
    const bottom = [corner(-1, -1, -1), corner(-1, 1, -1), corner(1, 1, -1), corner(1, -1, -1)] as const;
    this.addQuad(top[0], top[1], top[2], top[3], colour);
    for (let side = 0; side < 4; side += 1) {
      const next = (side + 1) % 4;
      this.addQuad(bottom[side] ?? top[0], bottom[next] ?? top[0], top[next] ?? top[0], top[side] ?? top[0], colour);
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}
