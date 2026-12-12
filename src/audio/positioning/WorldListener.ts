// The listener's ears are the camera: a place in the world is heard as loud
// and as far left or right as it appears on screen. Uses the world view's
// own projection (the same one the interface pins labels with), so sound
// always agrees with the picture.

import type { WorldPosition } from '../../simulation';
import { centrality, mixForPlacement, silence, type Mix, type ScreenPlacement } from './screenMix';

/** What sound needs from the 3D world view. */
export interface WorldProjection {
  screenPositionOf(x: number, y: number, z: number): { readonly left: number; readonly top: number } | null;
  groundHeightAt(x: number, z: number): number;
}

/**
 * A tile's two edges seen at a camera tilt between 30° and 56° below the
 * horizon have squared lengths summing to about 1.5 times a tile's
 * unforeshortened length squared; this turns them into pixels per tile.
 */
const foreshorteningAllowance = 1.5;

export class WorldListener {
  private viewWidth = 1;
  private viewHeight = 1;
  private readonly resizeObserver: ResizeObserver;

  constructor(
    private readonly projection: WorldProjection,
    viewElement: HTMLElement,
  ) {
    // Measured on resize rather than each update, so sound never forces the page to lay out.
    this.resizeObserver = new ResizeObserver(() => this.measure(viewElement));
    this.resizeObserver.observe(viewElement);
    this.measure(viewElement);
  }

  /** Where the place appears and how zoomed the view is there; null when it is behind the camera. */
  placementOf(position: WorldPosition): ScreenPlacement | null {
    const { column: x, row: z } = position;
    const y = Math.max(0, this.projection.groundHeightAt(x, z));
    const centre = this.projection.screenPositionOf(x, y, z);
    const east = this.projection.screenPositionOf(x + 1, y, z);
    const south = this.projection.screenPositionOf(x, y, z + 1);
    if (centre === null || east === null || south === null) {
      return null;
    }
    const squaredEdges = (east.left - centre.left) ** 2 + (east.top - centre.top) ** 2 + (south.left - centre.left) ** 2 + (south.top - centre.top) ** 2;
    const pixelsPerTile = Math.sqrt(squaredEdges / foreshorteningAllowance);
    return {
      left: centre.left,
      top: centre.top,
      viewWidth: this.viewWidth,
      viewHeight: this.viewHeight,
      tilesAcrossShortSide: pixelsPerTile > 0 ? Math.min(this.viewWidth, this.viewHeight) / pixelsPerTile : Infinity,
    };
  }

  /**
   * How central the place is in the view (1 in the middle, 0 beyond the
   * edges), from one cheap projection at sea level: the low hills shift a
   * tile on screen too little to matter for the ambience that asks.
   */
  centralityOf(position: WorldPosition): number {
    const point = this.projection.screenPositionOf(position.column, 0, position.row);
    return point === null ? 0 : centrality(point.left, point.top, this.viewWidth, this.viewHeight);
  }

  mixAt(position: WorldPosition): Mix {
    const placement = this.placementOf(position);
    return placement === null ? silence : mixForPlacement(placement);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
  }

  private measure(viewElement: HTMLElement): void {
    this.viewWidth = Math.max(1, viewElement.clientWidth);
    this.viewHeight = Math.max(1, viewElement.clientHeight);
  }
}
