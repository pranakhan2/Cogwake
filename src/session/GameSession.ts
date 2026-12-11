// One running game as the player experiences it: the world driver, the game
// speed and pause, autosaving, and announcements of every command's outcome
// so the interface can confirm successes and explain refusals.

import type { Command, CommandResult, GameState, Refusal } from '../simulation';
import type { GameData } from '../game-data';
import { writeAutosave } from './autosave';
import { Signal } from './Signal';
import type { WorldDriver } from './WorldDriver';

export const gameSpeedMultipliers = [1, 2, 3] as const;
export type GameSpeedMultiplier = (typeof gameSpeedMultipliers)[number];

export interface CommandOutcome {
  readonly command: Command;
  readonly result: CommandResult;
}

export interface RefusedCommand {
  readonly command: Command;
  readonly refusal: Refusal;
}

/** Long enough not to cost frame time, short enough that a closed tab loses little. */
const autosaveIntervalSeconds = 20;

export class GameSession {
  readonly commandSucceeded = new Signal<CommandOutcome>();
  readonly commandRefused = new Signal<RefusedCommand>();
  readonly speedChanged = new Signal();

  private currentSpeed: GameSpeedMultiplier = 1;
  private paused = false;
  private secondsSinceAutosave = 0;

  constructor(
    private readonly driver: WorldDriver,
    /** False for the development showcase, which must never overwrite a real save. */
    private readonly autosaveEnabled: boolean,
  ) {
    if (autosaveEnabled) {
      this.saveWhenThePageIsHidden();
    }
  }

  get state(): GameState {
    return this.driver.state;
  }

  get gameData(): GameData {
    return this.driver.gameData;
  }

  get tickProgress(): number {
    return this.driver.tickProgress;
  }

  get speed(): GameSpeedMultiplier {
    return this.currentSpeed;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  setSpeed(speed: GameSpeedMultiplier): void {
    this.currentSpeed = speed;
    this.paused = false;
    this.speedChanged.emit();
  }

  togglePause(): void {
    this.paused = !this.paused;
    this.speedChanged.emit();
  }

  /** Called once per rendered frame with the real time since the previous frame. */
  advanceFrame(elapsedSeconds: number): void {
    if (!this.paused) {
      this.driver.advance(elapsedSeconds * this.currentSpeed);
    }
    this.secondsSinceAutosave += elapsedSeconds;
    if (this.secondsSinceAutosave >= autosaveIntervalSeconds) {
      this.saveNow();
    }
  }

  submit(command: Command): CommandResult {
    const result = this.driver.submit(command);
    if (result.succeeded) {
      this.commandSucceeded.emit({ command, result });
    } else {
      this.commandRefused.emit({ command, refusal: result.refusal });
    }
    return result;
  }

  saveNow(): void {
    this.secondsSinceAutosave = 0;
    if (this.autosaveEnabled) {
      writeAutosave(this.driver.state);
    }
  }

  private saveWhenThePageIsHidden(): void {
    // Phones may kill a backgrounded tab without warning, so save on the way out.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.saveNow();
      }
    });
    window.addEventListener('pagehide', () => this.saveNow());
  }
}
