// Scrolls the map while a stroke is being drawn and the pointer rests near
// an edge of the screen, so a long line can be drawn in one go. It starts
// only once the pointer has stayed in the edge band a moment, so a stroke
// that merely passes near the edge does not set the map moving. The closer
// to the edge, the faster; the speed scales with the zoom so it feels the
// same from near or far.

import { Vector2 } from 'three';
import type { TransportToolContext } from './transportToolContext';

/** The band along each screen edge that scrolls, in CSS pixels. */
export const edgeScrollBandPixels = 40;
/** Screen-widths of ground scrolled per second at the very edge. */
const fullSpeedScreensPerSecond = 0.6;
/** How long the pointer must stay in the band before scrolling starts. */
const dwellSeconds = 0.3;

export class EdgeScroller {
  private secondsInBand = 0;

  constructor(private readonly context: TransportToolContext) {}

  /** Scrolls towards the edge the pointer is near, once it has dwelt there. Returns true if the map moved. */
  advance(screenPoint: Vector2, deltaSeconds: number): boolean {
    const push = edgePushAt(this.context, screenPoint);
    this.secondsInBand = push.lengthSq() === 0 ? 0 : this.secondsInBand + deltaSeconds;
    return this.secondsInBand >= dwellSeconds && scrollTowards(this.context, push, deltaSeconds);
  }

  stop(): void {
    this.secondsInBand = 0;
  }
}

function edgePushAt(context: TransportToolContext, screenPoint: Vector2): Vector2 {
  const { x: widthPixels, y: heightPixels } = context.viewportPixels;
  const pixelX = ((screenPoint.x + 1) / 2) * widthPixels;
  const pixelY = ((1 - screenPoint.y) / 2) * heightPixels;
  return new Vector2(edgePush(pixelX, widthPixels), -edgePush(pixelY, heightPixels));
}

function scrollTowards(context: TransportToolContext, push: Vector2, deltaSeconds: number): boolean {
  if (push.lengthSq() === 0 || deltaSeconds <= 0) {
    return false;
  }
  const centre = context.picker.groundPointAt(new Vector2(0, 0));
  const towards = context.picker.groundPointAt(push.clone().multiplyScalar(0.5));
  if (centre === null || towards === null) {
    return false;
  }
  const scale = fullSpeedScreensPerSecond * deltaSeconds * 2;
  context.panView((towards.x - centre.x) * scale, (towards.z - centre.z) * scale);
  return true;
}

/** -1 to 1 across the band at the low edge and the high edge; 0 elsewhere. */
function edgePush(pixel: number, extentPixels: number): number {
  if (pixel < edgeScrollBandPixels) {
    return -(1 - Math.max(pixel, 0) / edgeScrollBandPixels);
  }
  if (pixel > extentPixels - edgeScrollBandPixels) {
    return 1 - Math.max(extentPixels - pixel, 0) / edgeScrollBandPixels;
  }
  return 0;
}
