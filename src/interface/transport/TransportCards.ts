// The build menu's railway and road cards: draw track, place a station, draw
// a road, buy a train, and take up track or road. A drawing card hands the
// map its tool; the train card opens the railway panel, where the player
// chooses wagons and buys. Cards that cannot be used yet say why, and the
// one the goal card suggests is marked "Next step".

import type { ResourceAmounts } from '../../game-data';
import { trainCost } from '../../simulation';
import { costChips } from '../dom/costChips';
import { button, element, setAttributeIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph, type GlyphName } from '../dom/glyphs';
import { KeyedList, type KeyedRow } from '../dom/KeyedList';
import type { InterfaceContext } from '../InterfaceContext';
import { viewedIslandId } from '../queries/islandOverview';
import { hasTrack, railwayOf, railwayPanelTile } from '../queries/railwayFigures';
import { buildMenuText, toolCardText, transportToolWords, type OfferedTransportTool } from '../text';
import type { TransportToolController } from './TransportToolController';

interface TransportCardState {
  readonly tool: OfferedTransportTool;
  /** Why the card cannot be used now, or null when it can. */
  readonly unavailableNote: string | null;
  readonly isNextStep: boolean;
}

const offeredTools: readonly OfferedTransportTool[] = ['drawTrack', 'placeStation', 'buyTrain', 'drawRoad', 'removeTrack', 'removeRoad'];

const cardGlyphs: Readonly<Record<OfferedTransportTool, GlyphName>> = {
  drawTrack: 'track',
  placeStation: 'train',
  buyTrain: 'train',
  drawRoad: 'road',
  removeTrack: 'eraser',
  removeRoad: 'eraser',
};

export class TransportCards {
  readonly element = element('div', 'build-tray__cards build-tray__cards--transport');
  private readonly cards: KeyedList<TransportCardState>;

  constructor(
    private readonly context: InterfaceContext,
    private readonly tools: TransportToolController,
    /** Called once a card has been chosen, so the tray can close. */
    private readonly onChosen: () => void,
  ) {
    this.cards = new KeyedList(this.element, (card) => card.tool, (card) => this.createCard(card.tool));
  }

  refresh(): void {
    const recommended = this.recommendedTool();
    this.cards.update(
      offeredTools.map((tool) => {
        const unavailableNote = this.unavailableNoteFor(tool);
        return { tool, unavailableNote, isNextStep: unavailableNote === null && tool === recommended };
      }),
    );
  }

  private unavailableNoteFor(tool: OfferedTransportTool): string | null {
    if (!this.tools.isAvailable) {
      return toolCardText.needsWorldView;
    }
    const needsTrack = tool === 'placeStation' || tool === 'buyTrain' || tool === 'removeTrack';
    const session = this.context.session;
    return needsTrack && !hasTrack(railwayOf(session.state, viewedIslandId(session))) ? toolCardText.needsTrack : null;
  }

  /** The card matching the goal card's suggested action, if it suggests one of these. */
  private recommendedTool(): OfferedTransportTool | null {
    const action = this.context.guide.advice.action;
    switch (action?.kind) {
      case 'layTrack':
        return 'drawTrack';
      case 'placeStation':
        return 'placeStation';
      case 'layRoad':
        return 'drawRoad';
      case 'buyTrain':
        return 'buyTrain';
      default:
        return null;
    }
  }

  private createCard(tool: OfferedTransportTool): KeyedRow<TransportCardState> {
    const words = transportToolWords[tool];
    const recommendation = element('span', 'build-card__ribbon', buildMenuText.nextStep);
    const note = element('span', 'build-card__missing');
    const card = button(
      'build-card build-card--transport',
      [
        recommendation,
        element(
          'span',
          'build-card__header',
          element('span', 'build-card__glyph', glyph(cardGlyphs[tool])),
          element('span', 'build-card__titles', element('span', 'build-card__name', words.name), this.costRow(tool)),
        ),
        element('span', 'build-card__purpose', words.purpose),
        note,
      ],
      () => this.choose(tool),
    );
    card.dataset.transportTool = tool;
    return {
      element: card,
      update: (cardState) => {
        const isUnavailable = cardState.unavailableNote !== null;
        card.classList.toggle('is-unaffordable', isUnavailable);
        setAttributeIfChanged(card, 'aria-disabled', String(isUnavailable));
        card.classList.toggle('is-recommended', cardState.isNextStep);
        setVisible(recommendation, cardState.isNextStep);
        setVisible(note, isUnavailable);
        setTextIfChanged(note, cardState.unavailableNote ?? '');
      },
    };
  }

  private costRow(tool: OfferedTransportTool): HTMLElement {
    const settings = this.context.session.gameData.railway;
    const priced = (amounts: ResourceAmounts, before: string, after: string) =>
      element('span', 'build-card__cost', before, ...costChips(amounts, this.context.session.gameData), after);
    switch (tool) {
      case 'drawTrack':
        return priced(settings.trackCostPerTile, '', toolCardText.perTile);
      case 'drawRoad':
        return priced(this.context.session.gameData.roads.roadCostPerTile, '', toolCardText.perTile);
      case 'placeStation':
        return priced(settings.stationCost, '', '');
      case 'buyTrain':
        return priced(trainCost(['goodsWagon'], settings), toolCardText.from, '');
      case 'removeTrack':
      case 'removeRoad':
        return element('span', 'build-card__cost', toolCardText.refund);
    }
  }

  private choose(tool: OfferedTransportTool): void {
    const note = this.unavailableNoteFor(tool);
    if (note !== null) {
      this.context.toasts.show(note, 'refusal');
      return;
    }
    this.onChosen();
    if (tool === 'buyTrain') {
      this.openRailwayPanel();
    } else {
      this.tools.use(tool);
    }
  }

  private openRailwayPanel(): void {
    const session = this.context.session;
    const railway = railwayOf(session.state, viewedIslandId(session));
    const tile = railway === null ? null : railwayPanelTile(railway);
    if (tile !== null) {
      session.interaction.select({ kind: 'tile', tile });
    }
  }
}
