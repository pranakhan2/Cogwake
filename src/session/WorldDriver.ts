// What the presentation and interface need from whatever runs the world:
// the real Simulation in a normal game, or the development showcase, which
// animates a hand-made state itself. The Simulation class satisfies this as is.

import type { GameData } from '../game-data';
import type { Command, CommandResult, GameState } from '../simulation';

export interface WorldDriver {
  readonly state: GameState;
  readonly gameData: GameData;
  /** How far the clock is between the latest tick and the next, from 0 to 1. */
  readonly tickProgress: number;
  /** Moves the world on by real time; returns the number of ticks run. */
  advance(elapsedSeconds: number): number;
  submit(command: Command): CommandResult;
}
