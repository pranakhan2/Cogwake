// Debug drawings over the map: the catchment of every storehouse and station,
// workers' journeys as lines, building ids as labels, and stalled producers
// ringed in red. Drawn on a transparent canvas laid between the 3D world and
// the interface, by projecting world points through the world view's own
// camera (WorldView.screenPositionOf), so nothing in the 3D presentation
// changes. Redrawn every frame while any overlay is on; costs nothing when
// all are off.

import type { WorldView } from '../../presentation';
import type { GameSession } from '../../session';
import { element } from '../window/dom';
import { drawCatchments, drawJourneys, drawStalledProducers, type OverlayPainter } from './overlayPainters';
import { BuildingLabels } from './BuildingLabels';

export type OverlayName = 'catchments' | 'journeys' | 'labels' | 'stalled';
export const overlayNames: readonly OverlayName[] = ['catchments', 'journeys', 'labels', 'stalled'];

const painters: Record<Exclude<OverlayName, 'labels'>, (painter: OverlayPainter) => void> = {
  catchments: drawCatchments,
  journeys: drawJourneys,
  stalled: drawStalledProducers,
};

export class MapOverlays {
  private readonly canvas = element('canvas', 'debug-overlay-canvas');
  private readonly labels = new BuildingLabels();
  private readonly enabled = new Set<OverlayName>();
  private stopDrawing: (() => void) | null = null;

  constructor(
    private readonly session: GameSession,
    private readonly worldView: WorldView | null,
    private readonly onDrawn: (milliseconds: number) => void,
  ) {}

  get isAvailable(): boolean {
    return this.worldView !== null;
  }

  isOn(name: OverlayName): boolean {
    return this.enabled.has(name);
  }

  set(name: OverlayName, on: boolean): void {
    if (on) {
      this.enabled.add(name);
    } else {
      this.enabled.delete(name);
    }
    this.startOrStopDrawing();
  }

  dispose(): void {
    this.enabled.clear();
    this.startOrStopDrawing();
  }

  private startOrStopDrawing(): void {
    const worldView = this.worldView;
    if (this.enabled.size > 0 && this.stopDrawing === null && worldView !== null) {
      // Below the interface, so panels stay on top; above the world canvas.
      const interfaceLayer = document.getElementById('interface');
      document.body.insertBefore(this.canvas, interfaceLayer);
      document.body.insertBefore(this.labels.element, interfaceLayer);
      this.stopDrawing = worldView.frameDrawn.add(() => this.draw(worldView));
    } else if (this.enabled.size === 0 && this.stopDrawing !== null) {
      this.stopDrawing();
      this.stopDrawing = null;
      this.canvas.remove();
      this.labels.element.remove();
    }
    if (!this.enabled.has('labels')) {
      this.labels.clear();
    }
  }

  private draw(worldView: WorldView): void {
    const startedAt = performance.now();
    const drawing = this.preparedCanvas();
    if (drawing === null) {
      return;
    }
    const painter: OverlayPainter = {
      drawing,
      state: this.session.state,
      data: this.session.gameData,
      project: (column, row, heightAboveGround = 0.05) =>
        worldView.screenPositionOf(column, worldView.groundHeightAt(column, row) + heightAboveGround, row),
    };
    for (const name of this.enabled) {
      if (name !== 'labels') {
        painters[name](painter);
      }
    }
    if (this.enabled.has('labels')) {
      this.labels.update(painter);
    }
    this.onDrawn(performance.now() - startedAt);
  }

  private preparedCanvas(): CanvasRenderingContext2D | null {
    const pixelRatio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * pixelRatio);
    const height = Math.round(window.innerHeight * pixelRatio);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    const drawing = this.canvas.getContext('2d');
    if (drawing === null) {
      return null;
    }
    drawing.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    drawing.clearRect(0, 0, window.innerWidth, window.innerHeight);
    return drawing;
  }
}
