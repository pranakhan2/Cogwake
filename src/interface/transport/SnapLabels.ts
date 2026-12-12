// Small labels beside the rings the map draws where a route snaps on or
// crosses something ("joins the line", "closes the loop", "level crossing",
// "bridge"), one for each kind, so the player sees what the magnet will do
// before lifting the finger. They follow the map every frame.

import type { RouteNote, RouteNoteKind } from '../../presentation';
import { element, setTextIfChanged } from '../dom/elements';
import type { InterfaceContext } from '../InterfaceContext';
import { routeNoteText } from '../text';
import { isUnderPanel, placeBeside } from './screenAnchor';
import type { TransportToolController } from './TransportToolController';

/** Beside the ring, up and to the right of its tile. */
const labelOffset = { right: 46, above: 14 };

export class SnapLabels {
  readonly element = element('div', 'snap-labels');
  private readonly labels = new Map<RouteNoteKind, { readonly label: HTMLElement; note: RouteNote }>();

  constructor(context: InterfaceContext, private readonly tools: TransportToolController) {
    tools.changed.add(() => this.refresh());
    context.session.frameAdvanced.add(() => this.follow());
  }

  refresh(): void {
    const preview = this.tools.preview;
    const notes = preview !== null && (preview.tool === 'drawTrack' || preview.tool === 'drawRoad') ? preview.notes : [];
    const firstOfEachKind = new Map<RouteNoteKind, RouteNote>();
    for (const note of notes) {
      if (!firstOfEachKind.has(note.kind)) {
        firstOfEachKind.set(note.kind, note);
      }
    }
    for (const [kind, shown] of this.labels) {
      if (!firstOfEachKind.has(kind)) {
        shown.label.remove();
        this.labels.delete(kind);
      }
    }
    for (const [kind, note] of firstOfEachKind) {
      const shown = this.labels.get(kind);
      if (shown === undefined) {
        const label = element('span', `snap-label snap-label--${kind}`);
        label.dataset.testid = `snap-label-${kind}`;
        setTextIfChanged(label, routeNoteText[kind]);
        this.element.append(label);
        this.labels.set(kind, { label, note });
      } else {
        shown.note = note;
      }
    }
    this.follow();
  }

  private follow(): void {
    for (const { label, note } of this.labels.values()) {
      const point = this.tools.tileOnScreen(note.tile);
      // A ring hidden under a panel gets no label: it would sit on the panel's own words.
      label.hidden = point === null || isUnderPanel(point);
      if (point !== null && !label.hidden) {
        placeBeside(label, point, labelOffset);
      }
    }
  }
}
