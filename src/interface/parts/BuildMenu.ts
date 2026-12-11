// The build menu: a tray along the bottom of the screen with a card for each
// unlocked building (picture, name, purpose, cost). Cards the viewed island
// cannot afford are greyed and say what is missing. Choosing a card puts the
// map into placing mode; the mode hint bar then offers the way back out.

import type { BuildingKind } from '../../game-data';
import { Signal } from '../../session';
import { currentMilestone, storehousesOnIsland, unlockedBuildingKinds } from '../../simulation';
import { buildingPictureUrl, resourceIconUrl } from '../art';
import { button, element, iconImage, replaceChildrenIfChanged, setAttributeIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { KeyedList, type KeyedRow } from '../dom/KeyedList';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import { describeAmounts, missingForConstruction, type MissingResource } from '../queries/affordability';
import { islandName, viewedIslandId } from '../queries/islandOverview';
import { buildingPurposes, buildMenuText, placementText, recommendedBuilding } from '../text';

interface BuildCardState {
  readonly kind: BuildingKind;
  readonly missing: readonly MissingResource[];
  readonly isRecommended: boolean;
}

export class BuildMenu implements LivePart {
  readonly element = element('div', 'build-menu');
  readonly openButton: HTMLButtonElement;
  /** Emitted when the tray opens or closes. */
  readonly openChanged = new Signal();
  private readonly tray = element('section', 'panel build-tray');
  private readonly cards: KeyedList<BuildCardState>;
  private readonly lockedNote = element('div', 'build-card build-card--locked');
  /** On an island with no storehouse yet: build a harbour first and ship everything in. */
  private readonly islandNote = element('div', 'build-card build-card--note');
  private trayOpen = false;

  constructor(private readonly context: InterfaceContext) {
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
    this.tray.append(closeButton, element('div', 'build-tray__scroller', this.islandNote, cardRow, this.lockedNote));
    this.tray.hidden = true;
    this.element.append(this.tray, this.openButton);

    const interaction = context.session.interaction;
    interaction.modeChanged.add(() => this.refresh());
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
    interaction.returnToBrowsing();
    interaction.select(null);
    this.trayOpen = true;
    this.refresh();
    this.openChanged.emit();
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
    const isBrowsing = this.context.session.interaction.mode.kind === 'browsing';
    if (!isBrowsing) {
      this.trayOpen = false;
    }
    setVisible(this.tray, this.trayOpen);
    setVisible(this.openButton, isBrowsing && !this.trayOpen);
    if (this.trayOpen) {
      this.refreshCards();
    }
  }

  private refreshCards(): void {
    const session = this.context.session;
    const { state, gameData } = session;
    const islandId = viewedIslandId(session);
    const unlocked = new Set(unlockedBuildingKinds(state, gameData));
    const hasStores = storehousesOnIsland(state, gameData, islandId).length > 0;
    const isFirstMilestone = currentMilestone(state, gameData)?.id === gameData.milestones[0]?.id;
    this.cards.update(
      gameData.buildingKinds
        .filter((kind) => unlocked.has(kind))
        .map((kind) => ({
          kind,
          missing: missingForConstruction(state, gameData, kind, islandId),
          isRecommended: isFirstMilestone && hasStores && kind === recommendedBuilding,
        })),
    );
    setVisible(this.islandNote, !hasStores);
    setTextIfChanged(this.islandNote, hasStores ? '' : placementText.noStoresYet(islandName(state, islandId)));
    const lockedCount = gameData.buildingKinds.length - unlocked.size;
    setVisible(this.lockedNote, lockedCount > 0);
    setTextIfChanged(this.lockedNote, buildMenuText.lockedCount(lockedCount));
  }

  private createCard(kind: BuildingKind): KeyedRow<BuildCardState> {
    const data = this.context.session.gameData;
    const definition = data.buildings[kind];
    const costRow = element('span', 'build-card__cost');
    const missingNote = element('span', 'build-card__missing');
    const recommendation = element('span', 'build-card__ribbon', buildMenuText.startHere);
    const card = button(
      'build-card',
      [
        recommendation,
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
        const isAffordable = cardState.missing.length === 0;
        card.classList.toggle('is-unaffordable', !isAffordable);
        setAttributeIfChanged(card, 'aria-disabled', String(!isAffordable));
        setVisible(recommendation, cardState.isRecommended);
        card.classList.toggle('is-recommended', cardState.isRecommended);
        setVisible(missingNote, !isAffordable);
        setTextIfChanged(missingNote, isAffordable ? '' : buildMenuText.missing(describeAmounts(cardState.missing, data)));
        this.fillCost(costRow, kind, cardState.missing);
      },
    };
  }

  private fillCost(costRow: HTMLElement, kind: BuildingKind, missing: readonly MissingResource[]): void {
    const data = this.context.session.gameData;
    const cost = data.buildings[kind].constructionCost;
    const missingResources = new Set(missing.map((entry) => entry.resource));
    const costKey = [...missingResources].join(',');
    replaceChildrenIfChanged(costRow, costKey, () => {
      const parts = data.resourceKinds
        .filter((resource) => (cost[resource] ?? 0) > 0)
        .map((resource) =>
          element(
            'span',
            missingResources.has(resource) ? 'cost-chip is-missing' : 'cost-chip',
            iconImage(resourceIconUrl(resource), 'cost-chip__icon'),
            String(cost[resource]),
          ),
        );
      return parts.length > 0 ? parts : [buildMenuText.free];
    });
  }

  private choose(kind: BuildingKind): void {
    const session = this.context.session;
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
