// The shape every simulation system has. A system advances one aspect of the
// world by exactly one tick of 1 / ticksPerSecond seconds.

import type { GameData } from '../game-data';
import type { GameState } from './GameState';

export type SimulationSystem = (state: GameState, data: GameData) => void;

/** Seconds of game time that one tick represents. */
export function secondsPerTick(data: GameData): number {
  return 1 / data.simulation.ticksPerSecond;
}
