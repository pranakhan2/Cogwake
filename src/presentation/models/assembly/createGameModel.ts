// Wraps a finished model's object and its animators into the GameModel
// contract: one call per frame to animate it, one call to free it.

import { InstancedMesh, Mesh, MathUtils } from 'three';
import type { Material, Object3D } from 'three';
import type { Animator } from '../animation/Animator';
import type { GameModel } from '../GameModel';

export interface GameModelParts {
  readonly object: Object3D;
  readonly animators?: readonly Animator[];
  /** Materials made for this model alone (a flickering furnace, say); shared palette materials are not listed. */
  readonly ownedMaterials?: readonly Material[];
  /** How quickly machinery reaches full speed once work starts, per second. */
  readonly spinUpRate?: number;
}

const defaultSpinUpRate = 1.6;

/** Geometries used by many models at once (a smoke puff, say) carry this flag and are never disposed by one model. */
export const sharedGeometryFlag = 'sharesGeometry';

export function createGameModel(parts: GameModelParts): GameModel {
  const animators = parts.animators ?? [];
  const spinUpRate = parts.spinUpRate ?? defaultSpinUpRate;
  let activity = 0;

  return {
    object: parts.object,
    advanceAnimation(deltaSeconds: number, isActive: boolean): void {
      const target = isActive ? 1 : 0;
      activity = MathUtils.damp(activity, target, spinUpRate, deltaSeconds);
      for (const animator of animators) animator.advance(deltaSeconds, activity, isActive);
    },
    dispose(): void {
      parts.object.traverse((child) => {
        if (child instanceof InstancedMesh) child.dispose();
        if (child instanceof Mesh && child.userData[sharedGeometryFlag] !== true) child.geometry.dispose();
      });
      for (const material of parts.ownedMaterials ?? []) material.dispose();
    },
  };
}
