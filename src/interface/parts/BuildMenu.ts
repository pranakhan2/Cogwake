// The build menu: a tray along the bottom of the screen with the railway and
// road cards first (see TransportCards), then a card for each building
// (picture, name, purpose, cost). Cards the viewed island cannot
// afford are greyed and say what is missing; locked ones show a padlock and
// the goal that opens them; the one the goal card suggests is marked "Next
// step". Choosing a card puts the map into placing mode; the mode hint bar
// then offers the way back out.

import type { BuildingKind } from '../../game-data';
import { Signal } from '../../session';
import { storehousesOnIsland, unlockedBuildingKinds, type IslandId } from '../../simulation';
import { buildingPictureUrl } from '../art';
import { costChips } from '../dom/costChips';
import { button, element, iconImage, replaceChildrenIfChanged, setAttributeIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { KeyedList, type KeyedRow } from '../dom/KeyedList';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import { describeAmounts, missingForConstruction, type MissingResource } from '../queries/affordability';
import { islandName, viewedIslandId } from '../queries/islandOverview';
import { goalUnlocking, lockedNoteFor } from '../queries/unlocks';
import { buildingPurposes, buildMenuText, placementText } from '../text';
import { TransportCards } from '../transport/TransportCards';
import type { TransportToolController } from '../transport/TransportToolController';

interface BuildCardState {
  readonly kind: BuildingKind;
  readonly missing: readonly MissingResource[];
  readonly isNextStep: boolean;
  /** Which goal opens the building, in the player's words; null once it is unlocked. */
  readonly lockedNote: string | null;
}

export class BuildMenu implements LivePart {
  readonly element = element('div', 'build-menu');
  readonly openButton: HTMLButtonElement;
  /** Emitted when the tray opens or closes. */
  readonly openChanged = new Signal();
  readonly tray = element('section', 'panel build-tray');
  private readonly cards: KeyedList<BuildCardState>;
  private readonly transportCards: TransportCards;
  /** On an island with no storehouse yet: build a harbour first and ship everything in. */
  private readonly islandNote = element('div', 'build-card build-card--note');
  private trayOpen = false;

  constructor(
    private readonly context: InterfaceContext,
    private readonly tools: TransportToolController,
  ) {
    shieldMapFromPointerEvents(this.tray);
    this.tray.dataset.testid = 'build-tray';
    this.tray.setAttribute('aria-label', buildMenuText.title);
    this.openButton = button('build-button', [glyph('build'), element('span', 'build-button__label', buildMenuText.open)], () =>
      this.toggle(),
    );
    this.openButton.dataset.testid = 'build-button';
    shieldMapFromPointerEvents(this.openButton);

    const cardRow = element('div', 'build-tray__cards');
    this.cards = new KeyedList(cardRow, (card) => card.kind, (card) => this.createCard(card.kind));
    const closeButton = button('round-button close-button build-tray__close', glyph('close'), () => this.close());
    closeButton.setAttribute('aria-label', buildMenuText.close);
    this.transportCards = new TransportCards(context, tools, () => this.close());
    this.tray.append(closeButton, element('div', 'build-tray__scroller', this.islandNote, this.transportCards.element, cardRow));
    this.tray.hidden = true;
    this.element.append(this.tray, this.openButton);

    const interaction = context.session.interaction;
    interaction.modeChanged.add(() => this.refresh());
    tools.changed.add(() => this.refresh());
    // The tray and the inspection panel would crowd a phone screen, so selecting something closes the tray.
    interaction.selectionChanged.add(() => {
      if (interaction.selection !== null) {
        this.close();
      }
    });
  }

  get isOpen(): boolean {
    return this.trayOpen;
  }

  toggle(): void {
    if (this.trayOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  open(): void {
    const interaction = this.context.session.interaction;
    this.tools.putAway();
    interaction.returnToBrowsing();
    interaction.select(null);
    this.trayOpen = true;
    this.refresh();
    this.openChanged.emit();
    // The suggested card may sit off to the side on a narrow screen: bring it into view.
    this.tray.querySelector('.build-card.is-recommended')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  close(): void {
    if (!this.trayOpen) {
      return;
    }
    this.trayOpen = false;
    this.refresh();
    this.openChanged.emit();
  }

  refresh(): void {
    const isBrowsing = this.context.session.interaction.mode.kind === 'browsing' && this.tools.activeTool === null;
    if (!isBrowsing) {
      this.trayOpen = false;
    }
    setVisible(this.tray, this.trayOpen);
    setVisible(this.openButton, isBrowsing && !this.trayOpen);
    if (this.trayOpen) {
      this.transportCards.refresh();
      this.refreshCards();
    }
  }

  private refreshCards(): void {
    const session = this.context.session;
    const { state, gameData } = session;
    const islandId = viewedIslandId(session);
    const unlocked = new Set(unlockedBuildingKinds(state, gameData));
    const hasStores = storehousesOnIsland(state, gameData, islandId).length > 0;
    const nextStepKind = this.nextStepKindOn(islandId);
    // Unlocked buildings first, then the locked ones in the order their goals come.
    const kinds = [
      ...gameData.buildingKinds.filter((kind) => unlocked.has(kind)),
      ...gameData.buildingKinds
        .filter((kind) => !unlocked.has(kind))
        .sort((first, second) => goalUnlocking(gameData, first) - goalUnlocking(gameData, second)),
    ];
    this.cards.update(
      kinds.map((kind) => ({
        kind,
        missing: unlocked.has(kind) ? missingForConstruction(state, gameData, kind, islandId) : [],
        isNextStep: hasStores && kind === nextStepKind,
        lockedNote: unlocked.has(kind) ? null : lockedNoteFor(gameData, kind),
      })),
    );
    setVisible(this.islandNote, !hasStores);
    setTextIfChanged(this.islandNote, hasStores ? '' : placementText.noStoresYet(islandName(state, islandId)));
  }

  /** The building the goal card suggests building on this island, if any. */
  private nextStepKindOn(islandId: IslandId): BuildingKind | null {
    const action = this.context.guide.advice.action;
    return action !== null && action.kind === 'build' && action.islandId === islandId ? action.buildingKind : null;
  }

  private createCard(kind: BuildingKind): KeyedRow<BuildCardState> {
    const data = this.context.session.gameData;
    const definition = data.buildings[kind];
    const costRow = element('span', 'build-card__cost');
    const missingNote = element('span', 'build-card__missing');
    const recommendation = element('span', 'build-card__ribbon', buildMenuText.nextStep);
    const lockBadge = element('span', 'build-card__lock', glyph('lock'));
    const card = button(
      'build-card',
      [
        recommendation,
        lockBadge,
        element(
          'span',
          'build-card__header',
          iconImage(buildingPictureUrl(kind), 'build-card__picture'),
          element('span', 'build-card__titles', element('span', 'build-card__name', definition.displayName), costRow),
        ),
        element('span', 'build-card__purpose', buildingPurposes[kind]),
        missingNote,
      ],
      () => this.choose(kind),
    );
    card.dataset.buildingKind = kind;
    return {
      element: card,
      update: (cardState) => {
        const isLocked = cardState.lockedNote !== null;
        const isAffordable = cardState.missing.length === 0;
        card.classList.toggle('is-locked', isLocked);
        card.classList.toggle('is-unaffordable', !isAffordable);
        setAttributeIfChanged(card, 'aria-disabled', String(isLocked || !isAffordable));
        setVisible(recommendation, cardState.isNextStep);
        setVisible(lockBadge, isLocked);
        card.classList.toggle('is-recommended', cardState.isNextStep);
        const note = cardState.lockedNote ?? (isAffordable ? '' : buildMenuText.missing(describeAmounts(cardState.missing, data)));
        setVisible(missingNote, note !== '');
        setTextIfChanged(missingNote, note);
        this.fillCost(costRow, kind, cardState.missing);
      },
    };
  }

  private fillCost(costRow: HTMLElement, kind: BuildingKind, missing: readonly MissingResource[]): void {
    const data = this.context.session.gameData;
    const cost = data.buildings[kind].constructionCost;
    const missingResources = new Set(missing.map((entry) => entry.resource));
    replaceChildrenIfChanged(costRow, [...missingResources].join(','), () => {
      const chips = costChips(cost, data, missingResources);
      return chips.length > 0 ? chips : [buildMenuText.free];
    });
  }

  private choose(kind: BuildingKind): void {
    const session = this.context.session;
    const lockedNote = unlockedBuildingKinds(session.state, session.gameData).includes(kind)
      ? null
      : lockedNoteFor(session.gameData, kind);
    if (lockedNote !== null) {
      this.context.toasts.show(lockedNote, 'refusal');
      return;
    }
    const missing = missingForConstruction(session.state, session.gameData, kind, viewedIslandId(session));
    if (missing.length > 0) {
      this.context.toasts.show(buildMenuText.missing(describeAmounts(missing, session.gameData)), 'refusal');
      return;
    }
    this.trayOpen = false;
    session.interaction.select(null);
    session.interaction.setMode({ kind: 'placingBuilding', buildingKind: kind });
  }
}
