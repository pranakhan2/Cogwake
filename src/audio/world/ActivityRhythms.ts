// Plays the rhythms of whatever is busy and in earshot: chuffs and wheel
// clatter for running trains (paced by their real speed), and the work
// rhythms of carts, producers, building sites and ships. Each heard source
// keeps its own clock, scheduled a fraction of a second ahead on the audio
// clock so strokes land evenly however the frames fall.

import type { SoundPlayer } from '../engine/SoundPlayer';
import type { Activity } from '../listening/worldActivity';
import type { AudibleSource } from './audibleSources';
import { gapVariation, secondsBetweenChuffs, secondsBetweenRailJoints, workRhythms } from './rhythmPatterns';

/** How far ahead strokes are scheduled; longer than the gap between updates, short enough to follow the world. */
const lookaheadSeconds = 0.15;
/** A source newly heard starts within this long, at a random moment, so neighbours never start in step. */
const longestStartDelaySeconds = 0.6;
/** A clock this far behind (the tab was hidden) restarts rather than playing the missed strokes in a burst. */
const longestCatchUpSeconds = 0.3;
const chuffLevel = 0.75;
const clatterLevel = 0.45;

interface SourceClock {
  nextStrokeAt: number;
  stepIndex: number;
  /** Trains only: when the wheels next cross a rail joint. */
  nextJointAt: number;
}

export class ActivityRhythms {
  private readonly clocks = new Map<string, SourceClock>();

  constructor(private readonly player: SoundPlayer) {}

  /**
   * Schedules the strokes due in the next moment for the sources heard now.
   * `trainTilesPerSecond` turns a train's intensity into its real speed
   * (full speed times the game speed).
   */
  advance(now: number, heard: readonly AudibleSource[], trainTilesPerSecond: number): void {
    const heardKeys = new Set<string>();
    for (const source of heard) {
      heardKeys.add(source.activity.key);
      const clock = this.clockFor(source.activity.key, now);
      if (source.activity.kind === 'train') {
        this.playTrain(clock, source, now, source.activity.intensity * trainTilesPerSecond);
      } else {
        this.playWork(clock, source, now);
      }
    }
    for (const key of this.clocks.keys()) {
      if (!heardKeys.has(key)) {
        this.clocks.delete(key);
      }
    }
  }

  /** Forgets every clock, for when the world falls silent (paused, sound off). */
  silence(): void {
    this.clocks.clear();
  }

  private clockFor(key: string, now: number): SourceClock {
    let clock = this.clocks.get(key);
    if (clock === undefined) {
      const startAt = now + Math.random() * longestStartDelaySeconds;
      clock = { nextStrokeAt: startAt, stepIndex: Math.floor(Math.random() * 8), nextJointAt: startAt + Math.random() * 0.3 };
      this.clocks.set(key, clock);
    }
    if (clock.nextStrokeAt < now - longestCatchUpSeconds) {
      clock.nextStrokeAt = now;
      clock.nextJointAt = now;
    }
    return clock;
  }

  private playTrain(clock: SourceClock, source: AudibleSource, now: number, tilesPerSecond: number): void {
    const { activity, mix } = source;
    while (clock.nextStrokeAt < now + lookaheadSeconds) {
      this.player.play('trainChuff', { startTime: clock.nextStrokeAt, gain: mix.gain * chuffLevel, pan: mix.pan, details: detailsOf(activity) });
      clock.nextStrokeAt += secondsBetweenChuffs(tilesPerSecond);
    }
    const jointGap = secondsBetweenRailJoints(tilesPerSecond);
    if (jointGap === null) {
      clock.nextJointAt = now + lookaheadSeconds;
      return;
    }
    while (clock.nextJointAt < now + lookaheadSeconds) {
      this.player.play('trainClatter', { startTime: clock.nextJointAt, gain: mix.gain * clatterLevel, pan: mix.pan, details: detailsOf(activity) });
      clock.nextJointAt += jointGap;
    }
  }

  private playWork(clock: SourceClock, source: AudibleSource, now: number): void {
    const steps = workRhythms[source.activity.kind];
    if (steps === undefined || steps.length === 0) {
      return;
    }
    while (clock.nextStrokeAt < now + lookaheadSeconds) {
      const step = steps[clock.stepIndex % steps.length];
      if (step === undefined) {
        return;
      }
      this.player.play(step.sound, {
        startTime: clock.nextStrokeAt,
        gain: source.mix.gain * step.level,
        pan: source.mix.pan,
        details: { intensity: source.activity.intensity, heavy: step.heavy },
      });
      clock.nextStrokeAt += step.gapSeconds * (1 + (Math.random() * 2 - 1) * gapVariation);
      clock.stepIndex += 1;
    }
  }
}

function detailsOf(activity: Activity): { readonly intensity: number; readonly heavy: boolean } {
  return { intensity: activity.intensity, heavy: activity.heavy };
}
