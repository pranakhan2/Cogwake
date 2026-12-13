// What the player is doing with the map right now, shared by the 3D
// presentation (which reads taps and drags) and the HTML interface (which
// shows menus and panels): the current mode, what is selected, and which
// island the camera is looking at.

import type { BuildingKind } from '../game-data';
import type { BuildingId, IslandId, LoopTrainId, SeaRouteId, TileCoordinate, WorkerId } from '../simulation';
import { Signal } from './Signal';

export type InteractionMode =
  /** Taps inspect things; drags pan. */
  | { readonly kind: 'browsing' }
  /**
   * Valid tiles are highlighted; a tap builds there. When the goal card
   * started the placing, `suggestedTile` is the site it recommends (the
   * camera flies there), for the world view to mark.
   */
  | { readonly kind: 'placingBuilding'; readonly buildingKind: BuildingKind; readonly suggestedTile?: TileCoordinate }
  /** The world view opens its track drawing tool (see the presentation's TransportTools). */
  | { readonly kind: 'layingTrack' }
  /** Started from a harbour's panel; tapping or dragging to another harbour opens the route. */
  | { readonly kind: 'chartingSeaRoute'; readonly fromHarbourId: BuildingId };

export type Selection =
  | { readonly kind: 'building'; readonly buildingId: BuildingId }
  | { readonly kind: 'train'; readonly trainId: LoopTrainId }
  | { readonly kind: 'ship'; readonly seaRouteId: SeaRouteId }
  | { readonly kind: 'worker'; readonly workerId: WorkerId }
  /**
   * A tap on the ground or sea. The inspection panel shows what is there:
   * a station, works under way, the island's railway, or the bare terrain.
   */
  | { readonly kind: 'tile'; readonly tile: TileCoordinate };

const browsing: InteractionMode = { kind: 'browsing' };

export class InteractionState {
  readonly modeChanged = new Signal();
  readonly selectionChanged = new Signal();
  readonly focusedIslandChanged = new Signal();

  private currentMode: InteractionMode = browsing;
  private currentSelection: Selection | null = null;
  private currentFocusedIslandId: IslandId | null = null;

  get mode(): InteractionMode {
    return this.currentMode;
  }

  get selection(): Selection | null {
    return this.currentSelection;
  }

  /** The island the camera is over (or last was over); the storage bar shows its totals. */
  get focusedIslandId(): IslandId | null {
    return this.currentFocusedIslandId;
  }

  setMode(mode: InteractionMode): void {
    this.currentMode = mode;
    this.modeChanged.emit();
  }

  returnToBrowsing(): void {
    if (this.currentMode.kind !== 'browsing') {
      this.setMode(browsing);
    }
  }

  select(selection: Selection | null): void {
    this.currentSelection = selection;
    this.selectionChanged.emit();
  }

  focusIsland(islandId: IslandId): void {
    if (islandId !== this.currentFocusedIslandId) {
      this.currentFocusedIslandId = islandId;
      this.focusedIslandChanged.emit();
    }
  }
}
