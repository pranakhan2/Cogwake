// Numbers for judging how hard the world is working: how long frames take
// (both the time between frames and the script's own work per frame) and how
// much is drawn. For the development preview and for tuning quality tiers.

import type { WebGLRenderer } from 'three';

export interface FrameDiagnosticsReadout {
  /** Mean time between frames; 16.7 means 60 frames a second. */
  readonly averageFrameMilliseconds: number;
  /** Mean time the script spends per frame (simulation, updates, issuing draws), excluding GPU work. */
  readonly averageScriptMilliseconds: number;
  readonly drawCalls: number;
  readonly triangles: number;
}

/** Averages run over this many frames. */
const averagingFrames = 60;

export class FrameDiagnostics {
  private frameMilliseconds = 0;
  private scriptMilliseconds = 0;
  private drawCalls = 0;
  private triangles = 0;

  constructor(private readonly renderer: WebGLRenderer) {
    // Bloom and grading render several passes a frame; count them all together.
    renderer.info.autoReset = false;
  }

  get readout(): FrameDiagnosticsReadout {
    return {
      averageFrameMilliseconds: this.frameMilliseconds,
      averageScriptMilliseconds: this.scriptMilliseconds,
      drawCalls: this.drawCalls,
      triangles: this.triangles,
    };
  }

  startFrame(): void {
    this.renderer.info.reset();
  }

  endFrame(frameSeconds: number, scriptMilliseconds: number): void {
    const blend = 1 / averagingFrames;
    this.frameMilliseconds += (frameSeconds * 1000 - this.frameMilliseconds) * blend;
    this.scriptMilliseconds += (scriptMilliseconds - this.scriptMilliseconds) * blend;
    this.drawCalls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
  }
}
