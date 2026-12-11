// Quality tiers, so a mid-range phone stays smooth while a desktop gets the
// full look. The starting tier is guessed from the device; afterwards, if
// frames take too long for a while, the world steps down a tier by itself.
// The player (or the interface) can override the choice at any time.

export type QualityTier = 'low' | 'medium' | 'high';
export type QualityPreference = QualityTier | 'automatic';
export const qualityTiers: readonly QualityTier[] = ['low', 'medium', 'high'];

export interface QualitySettings {
  /** Device pixels per CSS pixel are capped here; phones often report 3. */
  readonly maximumPixelRatio: number;
  readonly shadowMapSizePixels: number;
  /** Bloom on gaslight and furnace glow, plus colour grading, rendered as extra passes. */
  readonly postProcessing: boolean;
  /** Fraction of scenery instances drawn: a lighter forest on weaker devices. */
  readonly sceneryDensity: number;
}

export const qualitySettings: Readonly<Record<QualityTier, QualitySettings>> = {
  low: { maximumPixelRatio: 1, shadowMapSizePixels: 1024, postProcessing: false, sceneryDensity: 0.6 },
  medium: { maximumPixelRatio: 1.5, shadowMapSizePixels: 2048, postProcessing: false, sceneryDensity: 1 },
  high: { maximumPixelRatio: 2, shadowMapSizePixels: 4096, postProcessing: true, sceneryDensity: 1 },
};

/** A first guess before any frame has been timed: touch devices start on medium. */
export function guessQualityTierForDevice(): QualityTier {
  const isTouchDevice = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
  const processorCount = navigator.hardwareConcurrency || 2;
  if (processorCount <= 2) {
    return 'low';
  }
  return isTouchDevice ? 'medium' : 'high';
}

/** Frames slower than this on average (about 45 frames a second) count as struggling. */
const slowFrameMilliseconds = 22;
/** How long frames are averaged before judging; long enough to ignore a hiccup. */
const judgingPeriodSeconds = 3;
/** Frames this long are pauses (a hidden tab, a debugger), not slowness. */
const ignoredFrameSeconds = 0.25;

/**
 * Watches frame times and says when the automatic tier should step down.
 * It never steps up again by itself, so the picture does not flip back and forth.
 */
export class FrameTimeMonitor {
  private secondsMeasured = 0;
  private framesMeasured = 0;
  private latestAverageMilliseconds = 0;

  /** The mean frame time over the last completed judging period. */
  get averageFrameMilliseconds(): number {
    return this.latestAverageMilliseconds;
  }

  /** Records one frame; returns true when the last period was too slow. */
  recordFrame(frameSeconds: number): boolean {
    if (frameSeconds > ignoredFrameSeconds) {
      return false;
    }
    this.secondsMeasured += frameSeconds;
    this.framesMeasured += 1;
    if (this.secondsMeasured < judgingPeriodSeconds) {
      return false;
    }
    this.latestAverageMilliseconds = (this.secondsMeasured / this.framesMeasured) * 1000;
    this.restart();
    return this.latestAverageMilliseconds > slowFrameMilliseconds;
  }

  restart(): void {
    this.secondsMeasured = 0;
    this.framesMeasured = 0;
  }
}

export function tierBelow(tier: QualityTier): QualityTier {
  return tier === 'high' ? 'medium' : 'low';
}
