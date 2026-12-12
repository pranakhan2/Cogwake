// A brief chip after a drag starts works: "Track staked out · Undo". Undo
// calls the works off with everything paid back. It fades after a few
// seconds, or as soon as the next stretch is started (which gets its own).

import { button, element, setTextIfChanged } from '../dom/elements';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import { undoChipText } from '../text';
import type { TransportToolController } from './TransportToolController';

const shownMilliseconds = 6000;

export class UndoChip {
  readonly element = element('div', 'undo-chip panel');
  private readonly words = element('span', 'undo-chip__words');
  private hideTimer: number | null = null;

  constructor(private readonly tools: TransportToolController) {
    shieldMapFromPointerEvents(this.element);
    this.element.dataset.testid = 'undo-chip';
    const undoButton = button('action-button undo-chip__undo', undoChipText.undo, () => this.undo());
    undoButton.dataset.testid = 'undo-button';
    this.element.append(this.words, undoButton);
    this.element.hidden = true;
    tools.commandFinished.add(({ tool, result }) => {
      if (result.done && (tool === 'drawTrack' || tool === 'drawRoad') && tools.undoable !== null) {
        this.show(tool === 'drawTrack' ? undoChipText.trackStarted : undoChipText.roadStarted);
      }
    });
  }

  private show(words: string): void {
    setTextIfChanged(this.words, words);
    this.element.hidden = false;
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
    }
    this.hideTimer = window.setTimeout(() => this.hide(), shownMilliseconds);
  }

  private undo(): void {
    this.hide();
    this.tools.undo();
  }

  private hide(): void {
    this.element.hidden = true;
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }
}
