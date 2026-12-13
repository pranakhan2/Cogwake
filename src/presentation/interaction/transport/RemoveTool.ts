// The one Remove tool: everything the player has built comes away with it.
// Dragging along track or road takes up a stretch exactly as the Take up
// tools do (the same EraseDragTool, so the same red ghost and refund tag).
// Tapping a building, a station or a train marks it in red and announces it
// with what would come back; a second tap on it (or "Remove it") takes it
// away, and a tap anywhere else lets it go.

import type { Vector2 } from 'three';
import type { RemovalTarget, TileCoordinate } from '../../../simulation';
import { tileAt } from '../../../simulation';
import type { TransportCommandResult } from '../../transportWorld';
import { tileKeyOf } from '../../entities/railway/drawnTrackPieces';
import { EraseDragTool } from './EraseDragTool';
import { roadEraseRules, trackEraseRules } from './eraseRules';
import type { TransportToolContext, TransportToolHandler } from './transportToolContext';

export class RemoveTool implements TransportToolHandler {
  private readonly trackEraser: EraseDragTool<unknown>;
  private readonly roadEraser: EraseDragTool<unknown>;
  /** The eraser that took the current (or waiting) stretch; null while none has. */
  private eraser: EraseDragTool<unknown> | null = null;
  private picked: RemovalTarget | null = null;
  /** The tile the finger picked the target on. */
  private pickedTile: TileCoordinate | null = null;

  constructor(private readonly context: TransportToolContext) {
    this.trackEraser = new EraseDragTool(context, trackEraseRules(context));
    this.roadEraser = new EraseDragTool(context, roadEraseRules(context));
  }

  /** A tap drops a stretch that waits; on a thing it picks it, and on the picked thing again it takes it away. */
  tap(screenPoint: Vector2): void {
    this.eraser?.tap();
    this.eraser = null;
    const target = this.targetAt(screenPoint);
    if (target !== null && this.picked !== null && sameTarget(target, this.picked)) {
      this.build();
    } else {
      this.pick(target);
    }
  }

  hover(): void {}

  /** Track first, as rails often run beside a road; a drag on neither pans the map. */
  claimDrag(startScreenPoint: Vector2): boolean {
    this.pick(null);
    this.eraser?.cancel();
    this.eraser = [this.trackEraser, this.roadEraser].find((eraser) => eraser.claimDrag(startScreenPoint)) ?? null;
    return this.eraser !== null;
  }

  dragMove(screenPoint: Vector2): void {
    this.eraser?.dragMove(screenPoint);
  }

  /** A short stretch comes up as the finger lifts; a long one waits for "Take it up". */
  dragEnd(screenPoint: Vector2, cancelled: boolean): void {
    this.eraser?.dragEnd(screenPoint, cancelled);
  }

  advance(deltaSeconds: number): void {
    this.eraser?.advance(deltaSeconds);
    if (this.picked !== null) {
      this.markPicked();
    }
  }

  build(): TransportCommandResult | null {
    const stretchResult = this.eraser?.build() ?? null;
    this.eraser = null;
    if (stretchResult !== null) {
      return stretchResult;
    }
    const target = this.picked;
    if (target === null) {
      return null;
    }
    const result = this.context.transport.commands.remove(target);
    this.context.announceOutcome({ tool: 'remove', result });
    this.pick(null);
    return result;
  }

  cancel(): void {
    this.eraser?.cancel();
    this.eraser = null;
    this.pick(null);
  }

  dispose(): void {
    this.cancel();
    this.trackEraser.dispose();
    this.roadEraser.dispose();
  }

  private pick(target: RemovalTarget | null): void {
    const hadPicked = this.picked !== null;
    this.picked = target;
    if (target === null) {
      this.context.overlay.showHover(null, 'neutral');
      if (hadPicked) {
        this.context.announcePreview(null);
      }
      return;
    }
    this.pickedTile = target.kind === 'building' ? this.buildingTile(target.buildingId) : null;
    const tile = this.tileOf(target);
    if (tile === null) {
      this.pick(null);
      return;
    }
    this.context.overlay.showHover(tile, 'invalid');
    this.context.announcePreview({ tool: 'remove', target, finger: tile });
  }

  /** Marks the picked thing's tile in red, following a train as it runs; lets go of what no longer exists. */
  private markPicked(): void {
    const tile = this.picked === null ? null : this.tileOf(this.picked);
    if (tile === null) {
      this.pick(null);
      return;
    }
    this.context.overlay.showHover(tile, 'invalid');
  }

  /** The building, train or station under the finger: a thing hit first, else what stands on the tile. */
  private targetAt(screenPoint: Vector2): RemovalTarget | null {
    const thing = this.context.picker.thingAt(screenPoint);
    if (thing?.kind === 'building') {
      return { kind: 'building', buildingId: thing.buildingId };
    }
    if (thing?.kind === 'train') {
      return { kind: 'train', trainId: thing.trainId };
    }
    const tile = this.context.picker.tileAt(screenPoint);
    return tile === null ? null : this.targetOnTile(tile);
  }

  private targetOnTile(tile: TileCoordinate): RemovalTarget | null {
    const world = this.context.transport.world();
    const buildingId = tileAt(world.map, tile)?.buildingId ?? null;
    if (buildingId !== null) {
      return { kind: 'building', buildingId };
    }
    const station = Object.values(world.railways)
      .flatMap((railway) => Object.values(railway.stations))
      .find((each) => tileKeyOf(each.tile) === tileKeyOf(tile));
    return station === undefined ? null : { kind: 'station', stationId: station.id };
  }

  /** Where a building stands, found once when it is picked. */
  private buildingTile(buildingId: string): TileCoordinate | null {
    const map = this.context.transport.world().map;
    const index = map.tiles.findIndex((tile) => tile.buildingId === buildingId);
    return index < 0 ? null : { column: index % map.widthTiles, row: Math.floor(index / map.widthTiles) };
  }

  /** Where the target stands now (a train's front), or null once it has gone. Buildings and stations stay where they were tapped. */
  private tileOf(target: RemovalTarget): TileCoordinate | null {
    const world = this.context.transport.world();
    const railways = Object.values(world.railways);
    switch (target.kind) {
      case 'building': {
        const tile = this.pickedTile;
        return tile !== null && tileAt(world.map, tile)?.buildingId === target.buildingId ? tile : null;
      }
      case 'station':
        return railways.map((railway) => railway.stations[target.stationId]).find((station) => station !== undefined)?.tile ?? null;
      case 'train':
        return railways.map((railway) => railway.trains[target.trainId]).find((train) => train !== undefined)?.trail.tiles[1] ?? null;
    }
  }
}

function sameTarget(first: RemovalTarget, second: RemovalTarget): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}
