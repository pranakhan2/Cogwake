// Placing a station: every tile where the railway rules allow one (plain
// straight finished track, not a curve, junction, bridge or level crossing)
// glows softly while the tool is in use. A finger dragged along the track
// carries the station with it, snapping to the nearest allowed tile, and
// lifting places it there; a tap on or beside an allowed tile places it too.
// A drag starting far from any allowed tile is left to the map, which pans.

import type { Vector2 } from 'three';
import type { TileCoordinate } from '../../../simulation';
import { tileAt } from '../../../simulation';
import { allTrackTiles, findStationRefusal } from '../../../simulation/railway';
import type { TransportCommandResult } from '../../transportWorld';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { tilesApart } from './fingerPath';
import type { TransportToolContext, TransportToolHandler } from './transportToolContext';

/** How far from the finger a station snaps to an allowed tile, in tiles. */
const snapReachTiles = 2;
const sitesRefreshSeconds = 1;

export class StationPickTool implements TransportToolHandler {
  private sites: TileCoordinate[] = [];
  private site: TileCoordinate | null = null;
  private isDragging = false;
  private secondsSinceSites = 0;

  constructor(private readonly context: TransportToolContext) {
    this.findSites();
  }

  tap(screenPoint: Vector2): void {
    this.followTo(screenPoint);
    this.place();
  }

  hover(screenPoint: Vector2): void {
    this.followTo(screenPoint);
  }

  claimDrag(startScreenPoint: Vector2): boolean {
    this.followTo(startScreenPoint);
    this.isDragging = this.site !== null;
    return this.isDragging;
  }

  dragMove(screenPoint: Vector2): void {
    this.followTo(screenPoint);
  }

  dragEnd(screenPoint: Vector2, cancelled: boolean): void {
    this.isDragging = false;
    if (cancelled) {
      this.cancel();
      return;
    }
    this.followTo(screenPoint);
    this.place();
  }

  advance(deltaSeconds: number): void {
    this.secondsSinceSites += deltaSeconds;
    if (this.secondsSinceSites >= sitesRefreshSeconds && !this.isDragging) {
      this.findSites();
    }
  }

  build(): TransportCommandResult | null {
    return null;
  }

  cancel(): void {
    this.site = null;
    this.context.overlay.showHover(null, 'neutral');
    this.context.announcePreview(null);
  }

  dispose(): void {
    this.cancel();
    this.context.overlay.hideTiles();
  }

  private place(): void {
    if (this.site === null) {
      return;
    }
    const result = this.context.transport.commands.placeStation(this.site);
    this.context.announceOutcome({ tool: 'placeStation', result });
    this.cancel();
    this.findSites();
  }

  /** Snaps the station to the allowed tile nearest the finger, if one is within reach. */
  private followTo(screenPoint: Vector2): void {
    const point = this.context.picker.groundPointAt(screenPoint);
    const finger = point === null ? null : { column: point.x, row: point.z };
    const nearest = finger === null ? null : nearestSite(this.sites, finger);
    this.site = nearest;
    this.context.overlay.showHover(nearest, 'valid');
    this.context.announcePreview(nearest === null ? null : { tool: 'placeStation', tile: nearest, refusal: null });
  }

  private findSites(): void {
    this.secondsSinceSites = 0;
    const world = this.context.transport.world();
    this.sites = Object.values(world.railways)
      .flatMap((railway) => allTrackTiles(railway).map((trackTile) => ({ railway, tile: trackTile.tile })))
      .filter(({ railway, tile }) => !world.reservedTileKeys.has(tileKeyOf(tile)) && tileAt(world.map, tile) !== null && findStationRefusal(railway, tile) === null)
      .map(({ tile }) => tile);
    this.context.overlay.showTiles(this.sites, []);
  }
}

function nearestSite(sites: readonly TileCoordinate[], finger: { readonly column: number; readonly row: number }): TileCoordinate | null {
  let nearest: TileCoordinate | null = null;
  let nearestDistance = Infinity;
  for (const site of sites) {
    const distance = Math.hypot(site.column - finger.column, site.row - finger.row);
    if (distance < nearestDistance) {
      nearest = site;
      nearestDistance = distance;
    }
  }
  const fingerTile = { column: Math.round(finger.column), row: Math.round(finger.row) };
  return nearest !== null && tilesApart(nearest, fingerTile) <= snapReachTiles ? nearest : null;
}
