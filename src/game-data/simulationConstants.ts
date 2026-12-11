// Fixed numbers that govern how the simulation clock runs.

export interface SimulationConstants {
  /** The simulation advances in whole ticks of 1 / ticksPerSecond seconds. */
  readonly ticksPerSecond: number;
  /**
   * The most ticks a single `advance` call will run. If the game was paused
   * by the device for longer, the extra time is dropped rather than replayed,
   * so returning to the game never freezes it while it catches up.
   */
  readonly maximumTicksPerAdvance: number;
}

export const simulationConstants: SimulationConstants = {
  ticksPerSecond: 10,
  maximumTicksPerAdvance: 50,
};
