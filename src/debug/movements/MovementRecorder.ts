// Keeps the movement log while the debug mode is on: compares the world with
// its previous snapshot whenever asked (after every frame that ran ticks,
// and around every command and debug tool) and appends what changed. The log
// is capped; the oldest entries fall off. Totals for the last minute are kept
// separately, so pausing or clearing the log does not falsify them.

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { ticksPerSecondOf } from '../state/stateAccess';
import { describeMovementsBetween } from './describeMovementsBetween';
import { takeHoldingsSnapshot, type HoldingsSnapshot } from './holdingsSnapshot';
import { totalsPerIslandSince, type IslandResourceTotals } from './movementTotals';
import type { Movement, MovementCause } from './movementTypes';

/** Enough for several minutes of a busy world; a fixed cap keeps memory flat however long the session. */
export const movementLogCapacity = 5000;
export const totalsWindowSeconds = 60;

/** A log entry, numbered in the order recorded so views can tell identical movements apart. */
export interface LoggedMovement extends Movement {
  readonly sequence: number;
}

export class MovementRecorder {
  private previous: HoldingsSnapshot;
  private readonly log: LoggedMovement[] = [];
  private readonly lastMinute: Movement[] = [];
  private paused = false;
  /** Grows with every entry ever appended, so views can tell whether anything is new. */
  private appendedCount = 0;

  constructor(
    private readonly readState: () => GameState,
    private readonly data: GameData,
  ) {
    this.previous = takeHoldingsSnapshot(readState(), data);
  }

  get entries(): readonly LoggedMovement[] {
    return this.log;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get version(): number {
    return this.appendedCount;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  clear(): void {
    this.log.length = 0;
    this.appendedCount += 1;
  }

  /**
   * Compares the world with the last snapshot and records the difference.
   * Call it after ticks ran, after a command, and around a debug tool's change.
   */
  observe(cause: MovementCause = 'simulation'): void {
    const state = this.readState();
    const next = takeHoldingsSnapshot(state, this.data);
    const movements = describeMovementsBetween(this.previous, next, cause);
    this.previous = next;
    if (movements.length === 0) {
      return;
    }
    this.lastMinute.push(...movements);
    this.forgetOlderThanTheWindow(state.tick);
    if (!this.paused) {
      this.log.push(...movements.map((movement, index) => ({ ...movement, sequence: this.appendedCount + index })));
      if (this.log.length > movementLogCapacity) {
        this.log.splice(0, this.log.length - movementLogCapacity);
      }
      this.appendedCount += movements.length;
    }
  }

  /** Starts afresh from the world as it is now, for example after a save was loaded. */
  resynchronise(): void {
    this.previous = takeHoldingsSnapshot(this.readState(), this.data);
  }

  totalsOverTheLastMinute(): IslandResourceTotals[] {
    return totalsPerIslandSince(this.lastMinute, this.windowStartTick(this.readState().tick));
  }

  private forgetOlderThanTheWindow(currentTick: number): void {
    const firstTick = this.windowStartTick(currentTick);
    const firstKept = this.lastMinute.findIndex((movement) => movement.tick >= firstTick);
    this.lastMinute.splice(0, firstKept === -1 ? this.lastMinute.length : firstKept);
  }

  private windowStartTick(currentTick: number): number {
    return currentTick - totalsWindowSeconds * ticksPerSecondOf(this.data);
  }
}
