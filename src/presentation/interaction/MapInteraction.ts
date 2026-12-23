// Routes the map's gestures to the railway or road tool in use, if any, or
// else to whichever interaction mode the player is in (browsing, placing a
// building, charting a sea route), and swaps the mode's markers over
// whenever the interface changes the mode. The session's 'layingTrack' mode
// opens the track drawing tool. While browsing it rings the selected thing,
// and with a mouse, faintly rings whatever the pointer is over too.

import type { Vector2 } from 'three';
import type { Selection } from '../../session/InteractionState';
import type { InteractionMode } from '../../session/InteractionState';
import type { MapGestureListener } from '../camera/MapGestures';
import { BrowsingMode } from './BrowsingMode';
import { ConnectionMode } from './ConnectionMode';
import type { InteractionContext, InteractionModeHandler } from './interactionContext';
import { PlacementMode } from './PlacementMode';
import { SelectionMarker } from './SelectionMarker';
import type { TransportToolbox } from './transport/TransportToolbox';

export class MapInteraction implements MapGestureListener {
  private handler: InteractionModeHandler;
  private readonly stopListening: () => void;
  private readonly selectionMarker: SelectionMarker;
  private readonly hoverMarker: SelectionMarker;
  /** Where the mouse pointer last moved to, until it has been looked up. */
  private pendingHoverPoint: Vector2 | null = null;
  private hovered: Selection | null = null;

  constructor(private readonly context: InteractionContext, private readonly tools: TransportToolbox) {
    this.selectionMarker = new SelectionMarker(context.markerParent, context.groundHeightAt, 'selection');
    this.hoverMarker = new SelectionMarker(context.markerParent, context.groundHeightAt, 'hover');
    this.handler = this.createHandler(context.interaction.mode);
    this.stopListening = context.interaction.modeChanged.add(() => this.switchMode(context.interaction.mode));
  }

  tap(screenPoint: Vector2): void {
    this.active.tap(screenPoint);
  }

  hover(screenPoint: Vector2): void {
    this.active.hover(screenPoint);
    this.pendingHoverPoint = screenPoint.clone();
  }

  claimDrag(startScreenPoint: Vector2): boolean {
    return this.active.claimDrag(startScreenPoint);
  }

  get dragsPastTheEdge(): boolean {
    return this.active.dragsPastTheEdge === true;
  }

  dragMove(screenPoint: Vector2): void {
    this.active.dragMove(screenPoint);
  }

  dragEnd(screenPoint: Vector2, cancelled: boolean): void {
    this.active.dragEnd(screenPoint, cancelled);
  }

  advance(deltaSeconds: number): void {
    this.active.advance(deltaSeconds);
    this.markSelection(deltaSeconds);
  }

  /** The tool in use takes the gestures; without one, the interaction mode does. */
  private get active(): InteractionModeHandler {
    return this.tools.handler ?? this.handler;
  }

  dispose(): void {
    this.stopListening();
    this.handler.dispose();
    this.selectionMarker.dispose();
    this.hoverMarker.dispose();
  }

  /** Rings the selected thing while browsing; other modes have markers of their own. */
  private markSelection(deltaSeconds: number): void {
    const { interaction, objectForSelection } = this.context;
    const selection = interaction.selection;
    const isBrowsing = interaction.mode.kind === 'browsing' && (this.tools.tool === null || this.tools.tool === 'pickTrain');
    this.markHovered(isBrowsing, selection, deltaSeconds);
    if (!isBrowsing || selection === null || selection.kind === 'tile') {
      this.selectionMarker.follow(null, 'building', deltaSeconds);
      return;
    }
    this.selectionMarker.follow(objectForSelection(selection), selection.kind, deltaSeconds);
  }

  /** Looks up what the pointer is over at most once a frame, and rings it unless it is already selected. */
  private markHovered(isBrowsing: boolean, selection: Selection | null, deltaSeconds: number): void {
    if (this.pendingHoverPoint !== null) {
      this.hovered = isBrowsing ? this.context.picker.thingAt(this.pendingHoverPoint) : null;
      this.pendingHoverPoint = null;
    }
    const hovered = this.hovered;
    const isAlreadySelected = hovered !== null && JSON.stringify(hovered) === JSON.stringify(selection);
    if (!isBrowsing || hovered === null || hovered.kind === 'tile' || isAlreadySelected) {
      this.hoverMarker.follow(null, 'building', deltaSeconds);
      return;
    }
    this.hoverMarker.follow(this.context.objectForSelection(hovered), hovered.kind, deltaSeconds);
  }

  private switchMode(mode: InteractionMode): void {
    this.handler.dispose();
    this.handler = this.createHandler(mode);
    if (mode.kind === 'layingTrack') {
      this.tools.useTool('drawTrack');
    } else if (this.tools.tool === 'drawTrack') {
      this.tools.useTool(null);
    }
  }

  private createHandler(mode: InteractionMode): InteractionModeHandler {
    switch (mode.kind) {
      case 'browsing':
        return new BrowsingMode(this.context);
      case 'placingBuilding':
        return new PlacementMode(this.context, mode.buildingKind, mode.suggestedTile ?? null);
      case 'layingTrack':
        return new BrowsingMode(this.context);
      case 'chartingSeaRoute':
        return new ConnectionMode(this.context, mode.fromHarbourId);
    }
  }
}
