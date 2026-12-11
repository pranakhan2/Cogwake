// Rolling record of recent frame times and simulation work, for the
// performance tab's figures and graph. Recording is a few array writes per
// frame; everything else is computed only when the tab asks.

/** About four seconds at 60 frames a second: enough for the graph to show a stutter. */
const framesKept = 240;
/** Timings are trimmed to the last second when read; this caps them while nobody reads. */
const entriesKeptUnread = 2000;

export interface FrameFigures {
  readonly framesPerSecond: number;
  readonly averageFrameMilliseconds: number;
  readonly worstFrameMilliseconds: number;
  readonly ticksPerSecond: number;
  /** Real milliseconds the simulation spent per tick, averaged; null until a tick has been timed. */
  readonly averageTickMilliseconds: number | null;
  /** Real milliseconds per second the debug mode itself spent (movement log, window refreshes, overlays). */
  readonly debugMillisecondsPerSecond: number;
}

export class FrameSampler {
  /** Ring buffer of frame times in milliseconds; `nextIndex` is where the next one goes. */
  readonly frameMilliseconds = new Float32Array(framesKept);
  private nextIndex = 0;
  private recordedFrames = 0;
  private readonly tickTimes: Array<{ readonly at: number; readonly ticks: number; readonly milliseconds: number }> = [];
  private readonly debugWork: Array<{ readonly at: number; readonly milliseconds: number }> = [];

  recordFrame(realSeconds: number): void {
    this.frameMilliseconds[this.nextIndex] = realSeconds * 1000;
    this.nextIndex = (this.nextIndex + 1) % framesKept;
    this.recordedFrames = Math.min(this.recordedFrames + 1, framesKept);
  }

  recordTicks(ticks: number, milliseconds: number, now: number): void {
    if (ticks > 0) {
      this.tickTimes.push({ at: now, ticks, milliseconds });
      keepAtMost(this.tickTimes, entriesKeptUnread);
    }
  }

  recordDebugWork(milliseconds: number, now: number): void {
    this.debugWork.push({ at: now, milliseconds });
    keepAtMost(this.debugWork, entriesKeptUnread);
  }

  /** Frame times oldest first, for drawing. */
  recentFrames(): number[] {
    const frames: number[] = [];
    for (let offset = framesKept - this.recordedFrames; offset < framesKept; offset += 1) {
      frames.push(this.frameMilliseconds[(this.nextIndex + offset) % framesKept] ?? 0);
    }
    return frames;
  }

  figures(now: number): FrameFigures {
    const frames = this.recentFrames().slice(-60).filter((milliseconds) => milliseconds > 0);
    const total = frames.reduce((sum, milliseconds) => sum + milliseconds, 0);
    const average = frames.length === 0 ? 0 : total / frames.length;
    const oneSecondAgo = now - 1000;
    while (this.tickTimes.length > 0 && (this.tickTimes[0]?.at ?? now) < oneSecondAgo) {
      this.tickTimes.shift();
    }
    while (this.debugWork.length > 0 && (this.debugWork[0]?.at ?? now) < oneSecondAgo) {
      this.debugWork.shift();
    }
    const ticks = this.tickTimes.reduce((sum, entry) => sum + entry.ticks, 0);
    const tickMilliseconds = this.tickTimes.reduce((sum, entry) => sum + entry.milliseconds, 0);
    return {
      framesPerSecond: average === 0 ? 0 : 1000 / average,
      averageFrameMilliseconds: average,
      worstFrameMilliseconds: frames.length === 0 ? 0 : Math.max(...frames),
      ticksPerSecond: ticks,
      averageTickMilliseconds: ticks === 0 ? null : tickMilliseconds / ticks,
      debugMillisecondsPerSecond: this.debugWork.reduce((sum, entry) => sum + entry.milliseconds, 0),
    };
  }
}

function keepAtMost(entries: unknown[], most: number): void {
  if (entries.length > most) {
    entries.splice(0, entries.length - most);
  }
}
