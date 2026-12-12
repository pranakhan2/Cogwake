// The inspector for a tile of ground or sea: what kind of ground it is, on
// which island, whether a road runs over it (with a button to take it up),
// and which unlocked buildings could stand there, each with a button that
// builds it on that tile straight away.

import type { BuildingKind } from '../../game-data';
import { findPlacementRefusal, hasRoad, tileAt, unlockedBuildingKinds, type TileCoordinate } from '../../simulation';
import { buildingPictureUrl } from '../art';
import { button, element, iconImage } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import type { InterfaceContext } from '../InterfaceContext';
import { inspectionLabels, tileText } from '../text';
import { inspectorSection, InspectorHeading, type Inspector } from './Inspector';

export class TileInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions = null;
  private readonly heading = new InspectorHeading(glyph('build'));
  private readonly buildOptions = element('div', 'tile-build-options');
  private readonly noOptions = element('p', 'inspector-footnote', inspectionLabels.nothingFitsHere);
  private readonly road: HTMLElement;

  constructor(
    private readonly context: InterfaceContext,
    private readonly tile: TileCoordinate,
  ) {
    const takeUpRoad = button('action-button', [glyph('eraser'), tileText.takeUpRoad], () =>
      context.session.submit({ kind: 'removeRoad', drawnTiles: [tile] }),
    );
    takeUpRoad.dataset.testid = 'take-up-road';
    this.road = element('section', 'inspector-section', element('p', 'inspector-text', tileText.road), takeUpRoad);
    this.element = element(
      'div',
      'inspector tile-inspector',
      this.heading.element,
      this.road,
      inspectorSection(inspectionLabels.buildHere, this.buildOptions, this.noOptions),
    );
  }

  refresh(): boolean {
    const { state, gameData } = this.context.session;
    const tile = tileAt(state.map, this.tile);
    if (tile === null) {
      return false;
    }
    const islandName = tile.islandId === null ? inspectionLabels.openSea : (state.islands[tile.islandId]?.name ?? '');
    this.heading.set(gameData.terrain[tile.terrain].displayName, islandName);
    this.road.hidden = !hasRoad(state.roads, this.tile);
    const fitting = this.buildingsThatFit();
    const key = fitting.join(',');
    if (this.buildOptions.dataset.key !== key) {
      this.buildOptions.dataset.key = key;
      this.buildOptions.replaceChildren(...fitting.map((kind) => this.buildButton(kind)));
    }
    this.noOptions.hidden = fitting.length > 0;
    return true;
  }

  /** Unlocked buildings whose placement rules this tile meets, whether or not the island can pay yet. */
  private buildingsThatFit(): BuildingKind[] {
    const { state, gameData } = this.context.session;
    return unlockedBuildingKinds(state, gameData).filter((kind) => {
      const refusal = findPlacementRefusal(state, gameData, kind, this.tile);
      return refusal === null || refusal.reason === 'cannotAfford';
    });
  }

  private buildButton(kind: BuildingKind): HTMLButtonElement {
    const { session } = this.context;
    const name = session.gameData.buildings[kind].displayName;
    return button('action-button tile-build-button', [iconImage(buildingPictureUrl(kind), 'tile-build-button__picture'), name], () => {
      const result = session.submit({ kind: 'placeBuilding', buildingKind: kind, tile: this.tile });
      if (result.succeeded && result.createdId !== null) {
        session.interaction.select({ kind: 'building', buildingId: result.createdId });
      }
    });
  }
}
