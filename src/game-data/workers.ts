// How workers move, how long they work and rest, and what hunger does to them.

export interface WorkerSettings {
  readonly walkingSpeedTilesPerSecond: number;
  /**
   * The farthest a worker will walk on one leg of a journey (home to work,
   * home to a station, station to work). Farther workplaces need a train.
   * Also the reach within which a cottage draws food from a storehouse or station.
   */
  readonly walkingRangeTiles: number;
  readonly shiftLengthSeconds: number;
  readonly restLengthSeconds: number;
  /** Work speed of a worker whose cottage is out of food (fed workers work at 1). */
  readonly hungryWorkSpeedFactor: number;
}

export const workerSettings: WorkerSettings = {
  walkingSpeedTilesPerSecond: 1.5,
  walkingRangeTiles: 8,
  shiftLengthSeconds: 60,
  restLengthSeconds: 30,
  hungryWorkSpeedFactor: 0.5,
};
