// Placing a building: every tile where the chosen building may stand glows
// softly on the ground, a see-through ghost of it follows the pointer, and a
// tap builds it. Storehouses and stations also show the catchment they would
// serve. When the goal card suggested a site, the ghost starts out standing
// there, so the player sees where to tap. After a successful placement the new building is selected and the
// map returns to browsing; a refusal leaves the mode open, and the session
// tells the interface why.

import type { Vector2 } from 'three';
import type { BuildingKind } from '../../game-data';
import { findPlacementRefusal, tileAt, type TileCoordinate } from '../../simulation';
import { buildingFacingYaw } from '../entities/BuildingViews';
import { GhostBuilding } from './GhostBuilding';
import type { InteractionContext, InteractionModeHandler } from './interactionContext';

/** Stock in storehouses changes as goods arrive, so valid sites are rechecked this often. */
const revalidateEverySeconds = 0.5;

export class PlacementMode implements InteractionModeHandler {
  private readonly ghost: GhostBuilding;
  private secondsSinceValidation = 0;
  private hoveredTile: TileCoordinate | null = null;

  constructor(
    private readonly context: InteractionContext,
    private readonly buildingKind: BuildingKind,
    suggestedTile: TileCoordinate | null = null,
  ) {
    this.ghost = new GhostBuilding(context.markerParent, context.groundHeightAt);
    this.highlightSites();
    if (suggestedTile !== null) {
      this.showHover(suggestedTile);
    }
  }

  tap(screenPoint: Vector2): void {
    const tile = this.context.picker.tileAt(screenPoint);
    if (tile === null) {
      return;
    }
    this.showHover(tile);
    const result = this.context.session.submit({ kind: 'placeBuilding', buildingKind: this.buildingKind, tile });
    if (result.succeeded && result.createdId !== null) {
      this.context.interaction.returnToBrowsing();
      this.context.interaction.select({ kind: 'building', buildingId: result.createdId });
    }
  }

  hover(screenPoint: Vector2): void {
    this.showHover(this.context.picker.tileAt(screenPoint));
  }

  claimDrag(): boolean {
    return false;
  }

  dragMove(): void {}

  dragEnd(): void {}

  advance(deltaSeconds: number): void {
    this.secondsSinceValidation += deltaSeconds;
    if (this.secondsSinceValidation >= revalidateEverySeconds) {
      this.highlightSites();
      this.showHover(this.hoveredTile);
    }
    this.ghost.advance(deltaSeconds);
  }

  dispose(): void {
    this.ghost.dispose();
    this.context.overlay.hideTiles();
    this.context.overlay.showHover(null, 'neutral');
    this.context.overlay.showCatchment(null, 0);
  }

  private showHover(tile: TileCoordinate | null): void {
    const { overlay, session } = this.context;
    this.hoveredTile = tile;
    if (tile === null || tileAt(session.state.map, tile) === null) {
      overlay.showHover(null, 'neutral');
      overlay.showCatchment(null, 0);
      this.ghost.hide();
      return;
    }
    const canBuild = findPlacementRefusal(session.state, session.gameData, this.buildingKind, tile) === null;
    overlay.showHover(tile, canBuild ? 'valid' : 'invalid');
    const radius = session.gameData.buildings[this.buildingKind].catchmentRadiusTiles;
    overlay.showCatchment(radius === null ? null : tile, radius ?? 0);
    this.ghost.show(this.buildingKind, tile, canBuild, buildingFacingYaw(session.state.map, this.buildingKind, tile));
  }

  /**
   * Highlights every site the building suits. Sites refused only because the
   * island cannot afford it are still shown, so the player sees where it
   * could go and hears about the cost when they tap.
   */
  private highlightSites(): void {
    this.secondsSinceValidation = 0;
    const { state, gameData } = this.context.session;
    const sites: TileCoordinate[] = [];
    for (let row = 0; row < state.map.heightTiles; row += 1) {
      for (let column = 0; column < state.map.widthTiles; column += 1) {
        const refusal = findPlacementRefusal(state, gameData, this.buildingKind, { column, row });
        if (refusal === null || refusal.reason === 'cannotAfford') {
          sites.push({ column, row });
        }
      }
    }
    this.context.overlay.showTiles(sites, []);
  }
}
