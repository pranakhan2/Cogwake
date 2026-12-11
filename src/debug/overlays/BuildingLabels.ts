// HTML labels pinned over every building ("#12 quarry"), kept by building id
// and moved with a transform each frame, so they stay sharp and cheap.

import { buildingsOf, shortId } from '../state/stateAccess';
import { element, setTextIfChanged } from '../window/dom';
import type { OverlayPainter } from './overlayPainters';

/** Labels float this far above the ground, in tiles, to clear the building's roof. */
const labelHeightTiles = 1.4;

export class BuildingLabels {
  readonly element = element('div', 'debug-overlay-labels');
  private readonly labelsById = new Map<string, HTMLElement>();

  update(painter: OverlayPainter): void {
    const seen = new Set<string>();
    for (const building of buildingsOf(painter.state)) {
      seen.add(building.id);
      const label = this.labelFor(building.id);
      setTextIfChanged(label, `${shortId(building.id)} ${building.kind}`);
      const position = painter.project(building.tile.column, building.tile.row, labelHeightTiles);
      const isOnScreen = position !== null && position.left > -50 && position.top > -20 && position.left < window.innerWidth + 50 && position.top < window.innerHeight + 20;
      label.hidden = !isOnScreen;
      if (isOnScreen && position !== null) {
        label.style.transform = `translate(${position.left.toFixed(1)}px, ${position.top.toFixed(1)}px) translate(-50%, -100%)`;
      }
    }
    for (const [buildingId, label] of this.labelsById) {
      if (!seen.has(buildingId)) {
        label.remove();
        this.labelsById.delete(buildingId);
      }
    }
  }

  clear(): void {
    this.labelsById.clear();
    this.element.replaceChildren();
  }

  private labelFor(buildingId: string): HTMLElement {
    let label = this.labelsById.get(buildingId);
    if (label === undefined) {
      label = element('span', 'debug-overlay-label');
      this.labelsById.set(buildingId, label);
      this.element.append(label);
    }
    return label;
  }
}
