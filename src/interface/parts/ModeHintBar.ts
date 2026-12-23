// While the map is placing a building or charting a sea route, a bar says
// what the mode is, what to tap next, and offers Cancel. Track drawing has
// the drawing bar instead (see src/interface/transport).

import type { InteractionMode } from '../../session';
import { buildingPictureUrl } from '../art';
import { button, element, iconImage, replaceChildrenIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import type { BuildingKind, VesselKind } from '../../game-data';
import { berthOf, startingIslandId, type IslandId } from '../../simulation';
import { amountsAsList, payingIslandFor } from '../queries/affordability';
import { islandName, viewedIslandId } from '../queries/islandOverview';
import { buildingName } from '../queries/names';
import { buildingPlacementHints, modeHintText, placementText, vesselWords } from '../text';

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
      case 'layingTrack':
        return null;
      case 'placingBuilding':
        return {
          pictureKey: mode.buildingKind,
          picture: () => iconImage(buildingPictureUrl(mode.buildingKind), 'mode-hint-bar__image'),
          title: modeHintText.placing(gameData.buildings[mode.buildingKind].displayName),
          hint: joinSentences(
            buildingPlacementHints[mode.buildingKind](gameData.roads.carts.rangeSeconds),
            this.paymentNote(mode.buildingKind),
          ),
        };
      case 'chartingSeaRoute': {
        const vessel = berthOf(gameData, state.buildings[mode.fromHarbourId]) ?? 'steamship';
        const picture = vessel === 'airship' ? 'airship' : 'anchor';
        return {
          pictureKey: picture,
          picture: () => glyph(picture),
          title: `${vesselWords[vessel].charting} · ${buildingName(state, gameData, mode.fromHarbourId)}`,
          hint: joinSentences(vesselWords[vessel].chartingHint, this.vesselPaymentNote(vessel, state.buildings[mode.fromHarbourId]?.islandId)),
        };
      }
    }
  }

  /** Who pays for the vessel, where it costs something and the island in view is not the one paying. */
  private vesselPaymentNote(vessel: VesselKind, payingIslandId: IslandId | undefined): string {
    const { session } = this.context;
    const isFree = amountsAsList(session.gameData.vehicles[vessel].cost, session.gameData).length === 0;
    return isFree || payingIslandId === undefined || payingIslandId === viewedIslandId(session) ? '' : placementText.vesselPayment(islandName(session.state, payingIslandId));
  }

  /** Who pays, where that is not simply "this island's stores". */
  private paymentNote(kind: BuildingKind): string {
    const { session } = this.context;
    const islandId = viewedIslandId(session);
    if (session.gameData.buildings[kind].berths !== undefined) {
      const dockName = session.gameData.buildings[kind].displayName.toLowerCase();
      const payingIslandId = payingIslandFor(session.state, session.gameData, kind, islandId);
      return payingIslandId === null
        ? placementText.dockPaymentUnknown(dockName)
        : placementText.dockPayment(dockName, islandName(session.state, payingIslandId));
    }
    const isHomeIsland = islandId === startingIslandId;
    return isHomeIsland ? '' : placementText.remoteIsland(islandName(session.state, islandId));
  }
}

function joinSentences(...sentences: string[]): string {
  return sentences.filter((sentence) => sentence !== '').join(' ');
}
