// Routes the map's gestures to whichever interaction mode the player is in
// (browsing, placing a building, laying a line, charting a sea route), and
// swaps the mode's markers over whenever the interface changes the mode.

import type { Vector2 } from 'three';
import type { InteractionMode } from '../../session/InteractionState';
import type { MapGestureListener } from '../camera/MapGestures';
import { BrowsingMode } from './BrowsingMode';
import { ConnectionMode } from './ConnectionMode';
import type { InteractionContext, InteractionModeHandler } from './interactionContext';
import { PlacementMode } from './PlacementMode';
import { SelectionMarker } from './SelectionMarker';

export class MapInteraction implements MapGestureListener {
  private handler: InteractionModeHandler;
  private readonly stopListening: () => void;
  private readonly selectionMarker: SelectionMarker;

  constructor(private readonly context: InteractionContext) {
    this.selectionMarker = new SelectionMarker(context.markerParent, context.groundHeightAt);
    this.handler = this.createHandler(context.interaction.mode);
    this.stopListening = context.interaction.modeChanged.add(() => this.switchMode(context.interaction.mode));
  }

  tap(screenPoint: Vector2): void {
    this.handler.tap(screenPoint);
  }

  hover(screenPoint: Vector2): void {
    this.handler.hover(screenPoint);
  }

  claimDrag(startScreenPoint: Vector2): boolean {
    return this.handler.claimDrag(startScreenPoint);
  }

  dragMove(screenPoint: Vector2): void {
    this.handler.dragMove(screenPoint);
  }

  dragEnd(screenPoint: Vector2, cancelled: boolean): void {
    this.handler.dragEnd(screenPoint, cancelled);
  }

  advance(deltaSeconds: number): void {
    this.handler.advance(deltaSeconds);
    this.markSelection(deltaSeconds);
  }

  dispose(): void {
    this.stopListening();
    this.handler.dispose();
    this.selectionMarker.dispose();
  }

  /** Rings the selected thing while browsing; other modes have markers of their own. */
  private markSelection(deltaSeconds: number): void {
    const { interaction, objectForSelection } = this.context;
    const selection = interaction.selection;
    const isBrowsing = interaction.mode.kind === 'browsing';
    if (!isBrowsing || selection === null || selection.kind === 'tile') {
      this.selectionMarker.follow(null, 'building', deltaSeconds);
      return;
    }
    this.selectionMarker.follow(objectForSelection(selection), selection.kind, deltaSeconds);
  }

  private switchMode(mode: InteractionMode): void {
    this.handler.dispose();
    this.handler = this.createHandler(mode);
  }

  private createHandler(mode: InteractionMode): InteractionModeHandler {
    switch (mode.kind) {
      case 'browsing':
        return new BrowsingMode(this.context);
      case 'placingBuilding':
        return new PlacementMode(this.context, mode.buildingKind);
      case 'layingTrack':
        return new ConnectionMode(this.context, 'trainLine', mode.fromStationId);
      case 'chartingSeaRoute':
        return new ConnectionMode(this.context, 'seaRoute', mode.fromHarbourId);
    }
  }
}
