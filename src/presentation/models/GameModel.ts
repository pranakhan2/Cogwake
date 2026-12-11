// The contract between the 3D models and the code that places them in the
// world. See docs/ART_GUIDE.md, "Model contract".

import type { Object3D } from 'three';

export interface GameModel {
  /** Add this to the scene. Its origin is on the ground at the tile centre; its front faces +Z. */
  readonly object: Object3D;
  /** Moves the model's own parts: smoke, wheels, gears, glow. */
  advanceAnimation(deltaSeconds: number, isActive: boolean): void;
  /** Frees the geometries and materials the model owns. */
  dispose(): void;
}
