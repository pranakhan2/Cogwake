// The little drop a newly placed building makes: it falls the last short way
// onto its plot, squashes a touch as it lands and springs back upright,
// raising a puff of dust. Half a second of weight that makes placing a
// building feel satisfying. A building finished on its construction site
// is already standing, so it skips the fall and only squashes and springs.

import type { Object3D } from 'three';

const dropHeightTiles = 0.28;
const fallSeconds = 0.2;
const springSeconds = 0.45;
const landingSquash = 0.14;
/** How many times the squash springs back and forth before it dies away. */
const springWobbles = 1.5;

export class PlacementSettle {
  private elapsedSeconds = 0;
  private hasLanded = false;

  /** `onLanding` is called once, the moment the building touches the ground. */
  constructor(private readonly onLanding: () => void, startsOnTheGround = false) {
    this.elapsedSeconds = startsOnTheGround ? fallSeconds : 0;
  }

  get isFinished(): boolean {
    return this.elapsedSeconds >= fallSeconds + springSeconds;
  }

  /** Moves the building's object for this moment of the settle; `restingHeight` is where it stands when done. */
  apply(object: Object3D, restingHeight: number, deltaSeconds: number): void {
    this.elapsedSeconds += deltaSeconds;
    if (this.elapsedSeconds < fallSeconds) {
      const fallen = (this.elapsedSeconds / fallSeconds) ** 2;
      object.position.y = restingHeight + dropHeightTiles * (1 - fallen);
      object.scale.set(0.96, 1.05, 0.96);
      return;
    }
    if (!this.hasLanded) {
      this.hasLanded = true;
      this.onLanding();
    }
    const springProgress = Math.min((this.elapsedSeconds - fallSeconds) / springSeconds, 1);
    const squash = landingSquash * Math.cos(springProgress * Math.PI * springWobbles) * (1 - springProgress) ** 2;
    object.position.y = restingHeight;
    object.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
  }
}
