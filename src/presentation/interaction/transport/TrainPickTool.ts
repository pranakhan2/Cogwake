// Choosing a train: a tap on any car of a train selects the whole train and
// announces it, for the interface to open its panel; a tap elsewhere does
// nothing, so a near miss does not end the choosing.

import type { Vector2 } from 'three';
import type { TransportCommandResult } from '../../transportWorld';
import type { TransportToolContext, TransportToolHandler } from './transportToolContext';

export class TrainPickTool implements TransportToolHandler {
  constructor(private readonly context: TransportToolContext) {}

  tap(screenPoint: Vector2): void {
    const picked = this.context.picker.thingAt(screenPoint);
    if (picked?.kind === 'train') {
      this.context.select(picked);
      this.context.announceTrainPicked(picked.trainLineId);
    }
  }

  hover(): void {}

  claimDrag(): boolean {
    return false;
  }

  dragMove(): void {}

  dragEnd(): void {}

  advance(): void {}

  confirm(): TransportCommandResult | null {
    return null;
  }

  cancel(): void {}

  dispose(): void {}
}
