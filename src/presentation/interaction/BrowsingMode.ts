// The ordinary mode: a tap selects whatever is under it (a building, train,
// ship, worker, or else the tile), and a selected depot, harbour or station
// shows its catchment on the ground.

import type { Vector2 } from 'three';
import type { InteractionContext, InteractionModeHandler } from './interactionContext';

export class BrowsingMode implements InteractionModeHandler {
  constructor(private readonly context: InteractionContext) {}

  tap(screenPoint: Vector2): void {
    this.context.interaction.select(this.context.picker.pick(screenPoint));
  }

  hover(): void {}

  claimDrag(): boolean {
    return false;
  }

  dragMove(): void {}

  dragEnd(): void {}

  advance(): void {
    const { session, interaction, overlay } = this.context;
    const selection = interaction.selection;
    const building = selection?.kind === 'building' ? session.state.buildings[selection.buildingId] : undefined;
    const radius = building === undefined ? null : session.gameData.buildings[building.kind].catchmentRadiusTiles;
    overlay.showCatchment(building !== undefined && radius !== null ? building.tile : null, radius ?? 0);
  }

  dispose(): void {
    this.context.overlay.showCatchment(null, 0);
  }
}
