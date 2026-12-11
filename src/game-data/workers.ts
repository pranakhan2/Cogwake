// How long workers work and rest, and what hunger does to them. How fast
// they walk, and how far one leg of a walk may be, is measured in time and
// lives with roads (roads.ts: walkingPace, walkingRangeSeconds), since roads
// and slopes change it.
//
// A shift is long enough that a commute of a full walking range still
// leaves most of the day for work, and a train makes distant workplaces
// worth commuting to.

export interface WorkerSettings {
  readonly shiftLengthSeconds: number;
  readonly restLengthSeconds: number;
  /** Work speed of a worker whose cottage is out of food (fed workers work at 1). */
  readonly hungryWorkSpeedFactor: number;
}

export const workerSettings: WorkerSettings = {
  shiftLengthSeconds: 150,
  restLengthSeconds: 40,
  hungryWorkSpeedFactor: 0.5,
};
