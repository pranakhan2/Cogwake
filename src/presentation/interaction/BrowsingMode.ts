// The ordinary mode: a tap selects whatever is under it (a building, train,
// ship, worker, or else the tile).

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

  advance(): void {}

  dispose(): void {}
}
