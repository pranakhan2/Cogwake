// While the map is in a mode other than browsing, a bar at the bottom of the
// screen says what the mode is, what to tap next, and offers Cancel.

import type { InteractionMode } from '../../session';
import { buildingPictureUrl } from '../art';
import { button, element, iconImage, replaceChildrenIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import type { BuildingKind } from '../../game-data';
import { payingIslandFor } from '../queries/affordability';
import { islandName, viewedIslandId } from '../queries/islandOverview';
import { buildingName } from '../queries/names';
import { buildingPlacementHints, modeHintText, placementText, railwayText } from '../text';

interface HintContent {
  /** Identifies the picture, so it is only rebuilt when the mode changes. */
  readonly pictureKey: string;
  readonly picture: () => Element;
  readonly title: string;
  readonly hint: string;
}

export class ModeHintBar implements LivePart {
  readonly element = element('div', 'panel mode-hint-bar');
  private readonly picture = element('span', 'mode-hint-bar__picture');
  private readonly title = element('strong', 'mode-hint-bar__title');
  private readonly hint = element('span', 'mode-hint-bar__hint');

  constructor(private readonly context: InterfaceContext) {
    shieldMapFromPointerEvents(this.element);
    this.element.dataset.testid = 'mode-hint-bar';
    this.element.setAttribute('role', 'status');
    const interaction = context.session.interaction;
    const cancelButton = button('action-button mode-hint-bar__cancel', [glyph('close'), modeHintText.cancel], () =>
      interaction.returnToBrowsing(),
    );
    this.element.append(this.picture, element('span', 'mode-hint-bar__text', this.title, this.hint), cancelButton);
    this.element.hidden = true;
    interaction.modeChanged.add(() => this.refresh());
  }

  refresh(): void {
    const content = this.contentFor(this.context.session.interaction.mode);
    setVisible(this.element, content !== null);
    if (content === null) {
      return;
    }
    replaceChildrenIfChanged(this.picture, content.pictureKey, () => [content.picture()]);
    setTextIfChanged(this.title, content.title);
    setTextIfChanged(this.hint, content.hint);
  }

  private contentFor(mode: InteractionMode): HintContent | null {
    const { state, gameData } = this.context.session;
    switch (mode.kind) {
      case 'browsing':
        return null;
      case 'placingBuilding':
        return {
          pictureKey: mode.buildingKind,
          picture: () => iconImage(buildingPictureUrl(mode.buildingKind), 'mode-hint-bar__image'),
          title: modeHintText.placing(gameData.buildings[mode.buildingKind].displayName),
          hint: joinSentences(
            buildingPlacementHints[mode.buildingKind](gameData.buildings.depot.catchmentRadiusTiles ?? 0),
            this.paymentNote(mode.buildingKind),
          ),
        };
      case 'layingTrack':
        return {
          pictureKey: 'track',
          picture: () => glyph('track'),
          title: `${modeHintText.layingTrack} · ${buildingName(state, gameData, mode.fromStationId)}`,
          hint: joinSentences(modeHintText.layingTrackHint, this.hasAnyTrainLine() ? '' : railwayText.shortLineIsFine),
        };
      case 'chartingSeaRoute':
        return {
          pictureKey: 'anchor',
          picture: () => glyph('anchor'),
          title: `${modeHintText.chartingSeaRoute} · ${buildingName(state, gameData, mode.fromHarbourId)}`,
          hint: modeHintText.chartingSeaRouteHint,
        };
    }
  }

  /** Who pays, where that is not simply "this island's stores". */
  private paymentNote(kind: BuildingKind): string {
    const { session } = this.context;
    const islandId = viewedIslandId(session);
    if (kind === 'harbour') {
      const payingIslandId = payingIslandFor(session.state, session.gameData, kind, islandId);
      return payingIslandId === null
        ? placementText.harbourPaymentUnknown
        : placementText.harbourPayment(islandName(session.state, payingIslandId));
    }
    const isHomeIsland = session.state.islands[islandId]?.role === 'home';
    return isHomeIsland ? '' : placementText.remoteIsland(islandName(session.state, islandId));
  }

  private hasAnyTrainLine(): boolean {
    return Object.keys(this.context.session.state.trainLines).length > 0;
  }
}

function joinSentences(...sentences: string[]): string {
  return sentences.filter((sentence) => sentence !== '').join(' ');
}
