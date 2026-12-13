// The panel beside the map that inspects whatever the player selected. It
// swaps in the right inspector when the selection changes, steps aside while
// the map is in another mode or a drawing tool is in hand (so the map stays
// clear), and closes itself when the thing inspected disappears. A
// construction site gets its own inspector until it is finished; a tapped
// tile opens its station, its works, the railway panel or the ground.

import { isUnderConstruction, type BuildingId, type TileCoordinate } from '../../simulation';
import type { Selection } from '../../session';
import { button, element, setVisible } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import { inspectionLabels } from '../text';
import { BuildingInspector } from './BuildingInspector';
import { ConstructionSiteInspector } from './ConstructionSiteInspector';
import type { Inspector } from './Inspector';
import { SeaRouteInspector } from './SeaRouteInspector';
import { TileInspector } from './TileInspector';
import { DormantTrackInspector } from './railway/DormantTrackInspector';
import { RailwayPanel } from './railway/RailwayPanel';
import { StationInspector } from './railway/StationInspector';
import { TrainInspector } from './railway/TrainInspector';
import { tileContentsKey, tileContentsOf } from './tileContents';
import { WorksInspector } from './WorksInspector';
import { WorkerInspector } from './WorkerInspector';

export class InspectionPanel implements LivePart {
  readonly element = element('aside', 'panel inspection-panel');
  private readonly body = element('div', 'inspection-panel__body');
  private readonly footer = element('div', 'inspection-panel__footer');
  private inspector: Inspector | null = null;
  /** What the selected tile held when its inspector was made; a change (works finished) swaps the inspector. */
  private shownTileKey: string | null = null;

  constructor(private readonly context: InterfaceContext) {
    shieldMapFromPointerEvents(this.element);
    this.element.dataset.testid = 'inspection-panel';
    const interaction = context.session.interaction;
    const closeButton = button('round-button close-button inspection-panel__close', glyph('close'), () =>
      interaction.select(null),
    );
    closeButton.setAttribute('aria-label', inspectionLabels.close);
    this.element.append(closeButton, this.body, this.footer);
    this.element.hidden = true;
    interaction.selectionChanged.add(() => this.showSelection());
    interaction.modeChanged.add(() => this.refresh());
    context.transport.changed.add(() => this.refresh());
  }

  refresh(): void {
    if (this.selectedTileChanged()) {
      this.showSelection();
      return;
    }
    const isBrowsing = this.context.session.interaction.mode.kind === 'browsing' && this.context.transport.activeTool === null;
    setVisible(this.element, this.inspector !== null && isBrowsing);
    if (this.inspector !== null && isBrowsing && !this.inspector.refresh()) {
      this.context.session.interaction.select(null);
    } else if (this.inspector?.needsRebuilding?.() === true) {
      this.showSelection();
    }
  }

  private showSelection(): void {
    const selection = this.context.session.interaction.selection;
    this.shownTileKey = null;
    this.inspector = selection === null ? null : this.inspectorFor(selection);
    this.body.replaceChildren(this.inspector?.element ?? '');
    this.footer.replaceChildren(this.inspector?.actions ?? '');
    this.footer.hidden = this.inspector?.actions === null;
    this.body.scrollTop = 0;
    this.refresh();
  }

  private inspectorFor(selection: Selection): Inspector | null {
    switch (selection.kind) {
      case 'building':
        return this.buildingInspectorFor(selection.buildingId);
      case 'train':
        return new TrainInspector(this.context, selection.trainId);
      case 'ship':
        return new SeaRouteInspector(this.context, selection.seaRouteId);
      case 'worker':
        return new WorkerInspector(this.context, selection.workerId);
      case 'tile':
        return this.tileInspectorFor(selection.tile);
    }
  }

  private tileInspectorFor(tile: TileCoordinate): Inspector {
    const contents = tileContentsOf(this.context.session.state, tile);
    this.shownTileKey = tileContentsKey(contents);
    switch (contents.kind) {
      case 'station':
        return new StationInspector(this.context, contents.stationId);
      case 'works':
        return new WorksInspector(this.context, contents.worksId);
      case 'track':
        return new RailwayPanel(this.context, contents.islandId);
      case 'dormantTrack':
        return new DormantTrackInspector(this.context, contents.islandId, tile);
      case 'ground':
        return new TileInspector(this.context, tile);
    }
  }

  private selectedTileChanged(): boolean {
    const selection = this.context.session.interaction.selection;
    return selection?.kind === 'tile' && this.shownTileKey !== tileContentsKey(tileContentsOf(this.context.session.state, selection.tile));
  }

  private buildingInspectorFor(buildingId: BuildingId): Inspector | null {
    const building = this.context.session.state.buildings[buildingId];
    if (building === undefined) {
      return null;
    }
    return isUnderConstruction(building)
      ? new ConstructionSiteInspector(this.context, buildingId, building.kind)
      : new BuildingInspector(this.context, buildingId, building);
  }
}
