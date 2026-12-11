// What every railway car model offers the world beyond the model contract:
// it can be told how fast it is really rolling, so wheels turn in step with
// the train (slowly on a climb) and a locomotive puffs harder at speed, and a
// goods wagon can show or hide its load.

import type { GameModel } from '../GameModel';

export interface RailwayCarModel extends GameModel {
  setSpeed(tilesPerSecond: number): void;
  /** A goods wagon shows its crates and sacks only while the train carries goods; other cars ignore this. */
  setLoaded(isLoaded: boolean): void;
}

/** The speed cars roll at until the world says otherwise, as in the model viewer. */
export const displaySpeedTilesPerSecond = 1.2;
