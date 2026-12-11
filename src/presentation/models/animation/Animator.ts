// The moving parts of a model: gears, wheels, smoke, glow. Each one is told
// how much time passed and how busy the model is.

export interface Animator {
  /**
   * @param deltaSeconds time since the last frame
   * @param activity eases from 0 (idle) to 1 (fully working), so machines spin up and wind down
   * @param isActive whether the model is working right now; new smoke is only made while it is
   */
  advance(deltaSeconds: number, activity: number, isActive: boolean): void;
}
