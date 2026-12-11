// How workers move, how long they work and rest, and what hunger does to them.
//
// The pace is set against the size of a building, which fills one tile: a
// worker strolls past one in about two and a half seconds. Everything else
// that involves walking is tuned to that pace: a full walking range is about
// twenty seconds on foot, a shift is long enough that a commute of that
// length still leaves most of the day for work, and a train (ten times
// quicker than walking) makes distant workplaces worth commuting to.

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
  walkingSpeedTilesPerSecond: 0.4,
  walkingRangeTiles: 8,
  shiftLengthSeconds: 150,
  restLengthSeconds: 40,
  hungryWorkSpeedFactor: 0.5,
};
