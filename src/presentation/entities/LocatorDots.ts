// Small round dots that float over workers once the camera is zoomed far out,
// where a true-to-scale figure is only a few pixels tall. Each dot is a fixed
// size on screen in the worker's coat colour with a thin dark rim, and they fade
// in only as the camera pulls back, so close views show just the people.
// Every dot is one point of a single Points object: one draw call.

import { BufferAttribute, BufferGeometry, CanvasTexture, Color, Points, PointsMaterial, MathUtils } from 'three';

/** On-screen size of a dot, in CSS pixels. */
const dotSizePixels = 9;
/** Dots fade in between these camera distances, in tiles. */
const fadeInFromDistanceTiles = 17;
const fullyShownFromDistanceTiles = 26;
const fullOpacity = 0.9;
/** Dots float this far above the worker's feet, so they sit over the head rather than the ground. */
export const locatorDotHeightTiles = 0.3;

export class LocatorDots {
  readonly points: Points;
  private readonly geometry = new BufferGeometry();
  private readonly texture = createDotTexture();
  private readonly material = new PointsMaterial({
    size: dotSizePixels,
    sizeAttenuation: false,
    vertexColors: true,
    map: this.texture,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.05,
  });
  private positions: Float32Array;
  private colours: Float32Array;
  private shown = 0;

  constructor(capacity: number) {
    this.positions = new Float32Array(capacity * 3);
    this.colours = new Float32Array(capacity * 3);
    this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new BufferAttribute(this.colours, 3));
    this.points = new Points(this.geometry, this.material);
    this.points.name = 'worker locator dots';
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
  }

  get capacity(): number {
    return this.positions.length / 3;
  }

  /** Makes room for at least `count` dots; the dots must be added again afterwards. */
  ensureCapacity(count: number): void {
    if (count <= this.capacity) {
      return;
    }
    this.positions = new Float32Array(count * 3);
    this.colours = new Float32Array(count * 3);
    // The old buffers have the wrong size; dispose them so the renderer uploads the new ones.
    this.geometry.dispose();
    this.geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new BufferAttribute(this.colours, 3));
  }

  /** Fades the dots in or out for how far away the camera is. */
  setCameraDistance(distanceTiles: number): void {
    const visibility = MathUtils.smoothstep(distanceTiles, fadeInFromDistanceTiles, fullyShownFromDistanceTiles);
    this.material.opacity = visibility * fullOpacity;
    this.points.visible = visibility > 0;
  }

  clear(): void {
    this.shown = 0;
  }

  add(x: number, y: number, z: number, colour: Color): void {
    if (this.shown >= this.capacity) {
      return;
    }
    this.positions.set([x, y, z], this.shown * 3);
    this.colours.set([colour.r, colour.g, colour.b], this.shown * 3);
    this.shown += 1;
  }

  finish(): void {
    this.geometry.setDrawRange(0, this.shown);
    const position = this.geometry.getAttribute('position');
    const colour = this.geometry.getAttribute('color');
    position.needsUpdate = true;
    colour.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}

/** A white disc with a thin dark rim; the vertex colour tints it. */
function createDotTexture(): CanvasTexture {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const drawing = canvas.getContext('2d');
  if (drawing !== null) {
    const middle = size / 2;
    drawing.fillStyle = 'rgba(40, 30, 18, 0.85)';
    drawing.beginPath();
    drawing.arc(middle, middle, middle - 1, 0, Math.PI * 2);
    drawing.fill();
    drawing.fillStyle = '#ffffff';
    drawing.beginPath();
    drawing.arc(middle, middle, middle - 4, 0, Math.PI * 2);
    drawing.fill();
  }
  return new CanvasTexture(canvas);
}
