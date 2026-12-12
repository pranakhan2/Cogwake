// One continuous sound (a bed: the sea, the furnace, a train rolling) whose
// loudness and stereo position follow the world smoothly. It starts its
// nodes only when it becomes audible and stops and disconnects them after a
// few quiet seconds, so beds cost nothing while nobody can hear them.

import { bedRecipes, type BedName, type PlayingBed } from '../recipes/bedRecipes';
import type { NoiseBank } from '../synthesis/noiseBank';
import type { AudioGraph } from './AudioGraph';
import type { BusName } from '../soundCatalogue';

/** Loudness changes glide with this time constant, so beds breathe rather than jump. */
const levelGlideSeconds = 0.35;
/** Below this the bed counts as silent. */
const audibleGain = 0.005;
/** A bed silent this long is stopped and its nodes released. */
const quietSecondsBeforeStopping = 3;

interface RunningBed {
  readonly sound: PlayingBed;
  readonly level: GainNode;
  readonly panner: StereoPannerNode;
}

export class ContinuousBed {
  private running: RunningBed | null = null;
  private quietSince: number | null = null;
  private currentGain = 0;

  constructor(
    readonly name: BedName,
    private readonly graph: AudioGraph,
    private readonly bus: BusName,
    private readonly noise: NoiseBank,
  ) {}

  get isRunning(): boolean {
    return this.running !== null;
  }

  /** The loudness it is heading for, 0 to 1. */
  get gain(): number {
    return this.currentGain;
  }

  /** Sets where the bed is heading: its loudness (0 to 1) and stereo position (-1 to 1). */
  set(gain: number, pan: number): void {
    const now = this.graph.context.currentTime;
    this.currentGain = gain;
    if (gain >= audibleGain) {
      this.quietSince = null;
      const running = this.running ?? this.start(now);
      running.level.gain.setTargetAtTime(gain, now, levelGlideSeconds);
      running.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, levelGlideSeconds);
      return;
    }
    if (this.running === null) {
      return;
    }
    this.running.level.gain.setTargetAtTime(0, now, levelGlideSeconds);
    this.quietSince ??= now;
    if (now - this.quietSince >= quietSecondsBeforeStopping) {
      this.stop();
    }
  }

  /** Stops at once (the caller has faded it, or the whole system is closing). */
  stop(): void {
    if (this.running === null) {
      return;
    }
    this.running.sound.stop(this.graph.context.currentTime);
    this.running.level.disconnect();
    this.running.panner.disconnect();
    this.running = null;
    this.quietSince = null;
  }

  private start(now: number): RunningBed {
    const context = this.graph.context;
    const level = context.createGain();
    level.gain.value = 0;
    const panner = context.createStereoPanner();
    level.connect(panner);
    panner.connect(this.graph.buses[this.bus]);
    const sound = bedRecipes[this.name]({ context, output: level, startTime: now, random: Math.random, noise: this.noise });
    this.running = { sound, level, panner };
    return this.running;
  }
}
