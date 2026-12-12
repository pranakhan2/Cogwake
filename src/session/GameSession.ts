// One running game as the player experiences it: the world driver, the game
// speed and pause, autosaving, what the player is doing with the map, and
// announcements of every command's outcome and every completed milestone, so
// the world view and the interface can react without knowing about each other.

import type { GameData, MilestoneDefinition, MilestoneId } from '../game-data';
import type { Command, CommandResult, GameState, Refusal } from '../simulation';
import { deleteAutosave, writeAutosave } from './autosave';
import { InteractionState } from './InteractionState';
import { Preferences } from './preferences';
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

/** One run of the world's clock that ran at least one tick, for the debug window's timings and movement log. */
export interface TicksRun {
  readonly ticks: number;
  /** Real time the ticks took to compute. */
  readonly milliseconds: number;
}

/** Why a game began from a fresh world although there was a save; the interface tells the player once. */
export type FreshStartReason = 'saveTooOldToConvert';

/** Long enough not to cost frame time, short enough that a closed tab loses little. */
const autosaveIntervalSeconds = 20;

export class GameSession {
  readonly commandSucceeded = new Signal<CommandOutcome>();
  readonly commandRefused = new Signal<RefusedCommand>();
  /** Emitted when the speed or the paused state changes. */
  readonly speedChanged = new Signal();
  /** Emitted at the end of every `advanceFrame`, paused or not, with the real seconds elapsed. */
  readonly frameAdvanced = new Signal<number>();
  /** Emitted once for each milestone the world completes, in chain order. */
  readonly milestoneCompleted = new Signal<MilestoneDefinition>();
  /** Emitted each time the world runs one or more ticks, with how many and how long they took. */
  readonly ticksRan = new Signal<TicksRun>();

  /** The current mode, selection and focused island, shared by the world view and the interface. */
  readonly interaction = new InteractionState();
  /** Settings that outlive this game, such as graphics quality. */
  readonly preferences = new Preferences();

  private freshStartReason: FreshStartReason | null = null;
  private currentSpeed: GameSpeedMultiplier = 1;
  private paused = false;
  private secondsSinceAutosave = 0;
  private autosaveEnabled: boolean;
  private announcedMilestoneCount: number;

  constructor(
    private readonly driver: WorldDriver,
    /** False for development scenarios, which must never overwrite a real save. */
    autosaveEnabled: boolean,
  ) {
    this.autosaveEnabled = autosaveEnabled;
    this.announcedMilestoneCount = driver.state.progression.completedMilestoneIds.length;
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

  /** How far the clock is between the latest tick and the next, from 0 to 1. */
  get tickProgress(): number {
    return this.driver.tickProgress;
  }

  /** Set when an old save could not be continued and this world was drawn up instead. */
  get startedAfreshBecause(): FreshStartReason | null {
    return this.freshStartReason;
  }

  noteStartedAfresh(reason: FreshStartReason): void {
    this.freshStartReason = reason;
  }

  get speed(): GameSpeedMultiplier {
    return this.currentSpeed;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  /** Choosing a speed also resumes a paused game: that is what a player pressing "2×" expects. */
  setSpeed(speed: GameSpeedMultiplier): void {
    this.currentSpeed = speed;
    this.paused = false;
    this.speedChanged.emit();
  }

  togglePause(): void {
    this.paused = !this.paused;
    this.speedChanged.emit();
  }

  /**
   * Called exactly once per rendered frame, by the world view's render loop,
   * with the real time since the previous frame.
   */
  advanceFrame(elapsedSeconds: number): void {
    if (!this.paused) {
      this.runWorldFor(elapsedSeconds * this.currentSpeed);
    }
    this.secondsSinceAutosave += elapsedSeconds;
    if (this.secondsSinceAutosave >= autosaveIntervalSeconds) {
      this.saveNow();
    }
    this.frameAdvanced.emit(elapsedSeconds);
  }

  /**
   * For the debug tools: runs exactly `tickCount` ticks now, one at a time,
   * whether or not the game is paused.
   */
  runTicks(tickCount: number): void {
    const secondsPerTick = 1 / this.driver.gameData.simulation.ticksPerSecond;
    for (let tick = 0; tick < tickCount; tick += 1) {
      this.runWorldFor(secondsPerTick);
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

  /**
   * Deletes the autosave and stops saving this game, so that the next page
   * load starts a fresh world. Used by "New game" just before the page reloads.
   */
  abandonWithoutSaving(): void {
    this.autosaveEnabled = false;
    deleteAutosave();
  }

  private runWorldFor(gameSeconds: number): void {
    const startedAt = performance.now();
    const ticks = this.driver.advance(gameSeconds);
    if (ticks > 0) {
      this.ticksRan.emit({ ticks, milliseconds: performance.now() - startedAt });
    }
    this.announceNewlyCompletedMilestones();
  }

  private announceNewlyCompletedMilestones(): void {
    const completedIds = this.driver.state.progression.completedMilestoneIds;
    while (this.announcedMilestoneCount < completedIds.length) {
      const milestone = this.milestoneWithId(completedIds[this.announcedMilestoneCount]);
      this.announcedMilestoneCount += 1;
      if (milestone !== null) {
        this.milestoneCompleted.emit(milestone);
      }
    }
  }

  private milestoneWithId(id: MilestoneId | undefined): MilestoneDefinition | null {
    return this.driver.gameData.milestones.find((milestone) => milestone.id === id) ?? null;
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
