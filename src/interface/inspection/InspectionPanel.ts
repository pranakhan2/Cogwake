// The panel beside the map that inspects whatever the player selected. It
// swaps in the right inspector when the selection changes, steps aside while
// the map is in another mode (so the map stays clear for laying track), and
// closes itself when the thing inspected disappears.

import type { Selection } from '../../session';
import { button, element, setVisible } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import { inspectionLabels } from '../text';
import { BuildingInspector } from './BuildingInspector';
import type { Inspector } from './Inspector';
import { SeaRouteInspector } from './SeaRouteInspector';
import { TrainLineInspector } from './TrainLineInspector';
import { WorkerInspector } from './WorkerInspector';

export class InspectionPanel implements LivePart {
  readonly element = element('aside', 'panel inspection-panel');
  private readonly body = element('div', 'inspection-panel__body');
  private inspector: Inspector | null = null;

  constructor(private readonly context: InterfaceContext) {
    shieldMapFromPointerEvents(this.element);
    this.element.dataset.testid = 'inspection-panel';
    const interaction = context.session.interaction;
    const closeButton = button('round-button close-button inspection-panel__close', glyph('close'), () =>
      interaction.select(null),
    );
    closeButton.setAttribute('aria-label', inspectionLabels.close);
    this.element.append(closeButton, this.body);
    this.element.hidden = true;
    interaction.selectionChanged.add(() => this.showSelection());
    interaction.modeChanged.add(() => this.refresh());
  }

  refresh(): void {
    const isBrowsing = this.context.session.interaction.mode.kind === 'browsing';
    setVisible(this.element, this.inspector !== null && isBrowsing);
    if (this.inspector !== null && isBrowsing && !this.inspector.refresh()) {
      this.context.session.interaction.select(null);
    }
  }

  private showSelection(): void {
    const selection = this.context.session.interaction.selection;
    this.inspector = selection === null ? null : this.inspectorFor(selection);
    this.body.replaceChildren(this.inspector?.element ?? '');
    this.body.scrollTop = 0;
    this.refresh();
  }

  private inspectorFor(selection: Selection): Inspector | null {
    const state = this.context.session.state;
    switch (selection.kind) {
      case 'building': {
        const building = state.buildings[selection.buildingId];
        return building === undefined ? null : new BuildingInspector(this.context, selection.buildingId, building);
      }
      case 'train':
        return new TrainLineInspector(this.context, selection.trainLineId);
      case 'ship':
        return new SeaRouteInspector(this.context, selection.seaRouteId);
      case 'worker':
        return new WorkerInspector(this.context, selection.workerId);
    }
  }
}
