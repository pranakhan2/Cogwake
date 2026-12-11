// A small rolling graph of recent frame times: one bar per frame, with guide
// lines at 60 and 30 frames a second. Redrawn only when the performance tab
// refreshes, never per frame.

import { element } from '../window/dom';

/** The graph's top is at least this; it grows to fit slower frames so their shape still shows. */
const smallestGraphTopMilliseconds = 50;
const guideLines = [
  { milliseconds: 1000 / 60, label: '60' },
  { milliseconds: 1000 / 30, label: '30' },
];

export class FrameGraph {
  readonly element = element('canvas', 'debug-frame-graph');

  draw(frameMilliseconds: readonly number[]): void {
    const canvas = this.element;
    const pixelRatio = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
    const height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const drawing = canvas.getContext('2d');
    if (drawing === null) {
      return;
    }
    drawing.clearRect(0, 0, width, height);
    const topMilliseconds = Math.max(smallestGraphTopMilliseconds, ...frameMilliseconds) * 1.1;
    const heightOf = (milliseconds: number) => Math.min(height, (milliseconds / topMilliseconds) * height);
    const barWidth = width / Math.max(frameMilliseconds.length, 1);
    frameMilliseconds.forEach((milliseconds, index) => {
      drawing.fillStyle = milliseconds > 1000 / 30 ? '#e5484d' : milliseconds > 1000 / 50 ? '#f5a524' : '#46a758';
      const barHeight = heightOf(milliseconds);
      drawing.fillRect(index * barWidth, height - barHeight, Math.max(1, barWidth - 0.5), barHeight);
    });
    drawing.font = `${10 * pixelRatio}px ui-monospace, monospace`;
    for (const guide of guideLines) {
      const y = height - heightOf(guide.milliseconds);
      drawing.fillStyle = 'rgba(255,255,255,0.35)';
      drawing.fillRect(0, y, width, Math.max(1, pixelRatio));
      drawing.fillText(`${guide.label} fps`, 4 * pixelRatio, y - 3 * pixelRatio);
    }
    drawing.fillStyle = 'rgba(255,255,255,0.6)';
    drawing.fillText(`${topMilliseconds.toFixed(0)} ms`, width - 60 * pixelRatio, 12 * pixelRatio);
  }
}
