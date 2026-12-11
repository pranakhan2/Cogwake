// Testing speeds beyond the game's own 1×–3×, and stepping the world while
// paused. The session runs the world at its own speed every frame; at a
// testing speed this runs the extra ticks after each frame, one at a time
// (so the movement log still sees every tick on its own).

import type { GameSession } from '../../session';
import { ticksPerSecondOf } from '../state/stateAccess';

/** Faster than a player can choose; only for watching long processes quickly. */
export const testingSpeedMultipliers = [5, 10, 20] as const;
export type TestingSpeedMultiplier = (typeof testingSpeedMultipliers)[number];

/** The most extra ticks run after one frame, so a slow frame cannot snowball into a frozen page. */
const mostExtraTicksPerFrame = 40;

export class DebugClock {
  private testingSpeed: TestingSpeedMultiplier | null = null;
  private owedTicks = 0;
  private readonly unsubscribers: Array<() => void>;

  constructor(private readonly session: GameSession) {
    this.unsubscribers = [
      session.frameAdvanced.add((elapsedSeconds) => this.runExtraTicks(elapsedSeconds)),
      // Choosing 1× or 2× in the game's own controls ends the testing speed.
      session.speedChanged.add(() => this.forgetTestingSpeedIfOverridden()),
    ];
  }

  /** The speed the world is running at: a testing speed, or the session's own. */
  get speed(): number {
    return this.testingSpeed ?? this.session.speed;
  }

  get isTestingSpeed(): boolean {
    return this.testingSpeed !== null;
  }

  setTestingSpeed(speed: TestingSpeedMultiplier): void {
    this.owedTicks = 0;
    // The session runs at 3×; the clock adds the rest.
    this.session.setSpeed(3);
    this.testingSpeed = speed;
  }

  setNormalSpeed(speed: 1 | 2 | 3): void {
    this.testingSpeed = null;
    this.session.setSpeed(speed);
  }

  /** Runs whole ticks now, paused or not. */
  step(ticks: number): void {
    this.session.runTicks(ticks);
  }

  stepSeconds(seconds: number): void {
    this.step(Math.round(seconds * ticksPerSecondOf(this.session.gameData)));
  }

  dispose(): void {
    this.unsubscribers.forEach((unsubscribe) => unsubscribe());
  }

  private runExtraTicks(elapsedSeconds: number): void {
    if (this.testingSpeed === null || this.session.isPaused) {
      return;
    }
    const extraSpeed = this.testingSpeed - this.session.speed;
    this.owedTicks += elapsedSeconds * extraSpeed * ticksPerSecondOf(this.session.gameData);
    const ticksNow = Math.min(Math.floor(this.owedTicks), mostExtraTicksPerFrame);
    this.owedTicks = Math.min(this.owedTicks - ticksNow, mostExtraTicksPerFrame);
    this.session.runTicks(ticksNow);
  }

  private forgetTestingSpeedIfOverridden(): void {
    if (this.testingSpeed !== null && this.session.speed !== 3) {
      this.testingSpeed = null;
    }
  }
}
