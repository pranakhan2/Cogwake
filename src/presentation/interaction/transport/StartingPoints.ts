// Pulsing rings on the good places to put a finger down while a drawing tool
// is in use: the ends of the line (or dead ends of the road) and the end of
// the stretch just started, so the next drag carries the line on. Looked up
// again every second, as works finish and lines grow.

import type { TileCoordinate } from '../../../simulation';
import type { GroundOverlay } from '../../world/GroundOverlay';

const refreshSeconds = 1;

export class StartingPoints {
  /** Where the last stretch started ends. */
  private builtEnd: TileCoordinate | null = null;
  private secondsSinceShown = 0;

  constructor(private readonly overlay: GroundOverlay, private readonly find: () => TileCoordinate[]) {
    this.show();
  }

  rememberBuiltEnd(tile: TileCoordinate | null): void {
    this.builtEnd = tile;
    this.show();
  }

  advance(deltaSeconds: number): void {
    this.secondsSinceShown += deltaSeconds;
    if (this.secondsSinceShown >= refreshSeconds) {
      this.show();
    }
  }

  dispose(): void {
    this.overlay.hideTiles();
  }

  private show(): void {
    this.secondsSinceShown = 0;
    const points = this.find();
    this.overlay.showTiles([], this.builtEnd === null ? points : [...points, this.builtEnd]);
  }
}
