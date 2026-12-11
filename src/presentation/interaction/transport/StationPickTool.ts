// Placing a station: the tile under the pointer glows teal where the
// railway rules allow a station (plain straight track, not on a bridge or
// a level crossing) and red where they do not, and a tap places it.

import type { Vector2 } from 'three';
import type { TileCoordinate } from '../../../simulation';
import { tileAt } from '../../../simulation';
import { findStationRefusal } from '../../../simulation/railway';
import type { TransportCommandResult } from '../../transportWorld';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import type { TransportToolContext, TransportToolHandler } from './transportToolContext';
import type { TransportPreview } from './transportTools';

export class StationPickTool implements TransportToolHandler {
  constructor(private readonly context: TransportToolContext) {}

  tap(screenPoint: Vector2): void {
    const tile = this.context.picker.tileAt(screenPoint);
    if (tile === null) {
      return;
    }
    const preview = this.show(tile);
    if (preview.tool === 'placeStation' && preview.refusal === null) {
      const result = this.context.transport.commands.placeStation(tile);
      this.context.announceOutcome({ tool: 'placeStation', result });
    }
  }

  hover(screenPoint: Vector2): void {
    const tile = this.context.picker.tileAt(screenPoint);
    if (tile === null) {
      this.context.overlay.showHover(null, 'neutral');
      this.context.announcePreview(null);
    } else {
      this.show(tile);
    }
  }

  claimDrag(): boolean {
    return false;
  }

  dragMove(): void {}

  dragEnd(): void {}

  advance(): void {}

  confirm(): TransportCommandResult | null {
    return null;
  }

  cancel(): void {
    this.context.overlay.showHover(null, 'neutral');
    this.context.announcePreview(null);
  }

  dispose(): void {
    this.cancel();
  }

  private show(tile: TileCoordinate): TransportPreview {
    const world = this.context.transport.world();
    const islandId = tileAt(world.map, tile)?.islandId ?? null;
    const railway = islandId === null ? undefined : world.railways[islandId];
    const refusal = railway === undefined ? 'noTrackHere' : world.reservedTileKeys.has(tileKeyOf(tile)) ? 'tileReserved' : findStationRefusal(railway, tile);
    this.context.overlay.showHover(tile, refusal === null ? 'valid' : 'invalid');
    const preview: TransportPreview = { tool: 'placeStation', tile, refusal };
    this.context.announcePreview(preview);
    return preview;
  }
}
