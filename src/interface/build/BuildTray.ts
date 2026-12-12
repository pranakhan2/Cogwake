// The tray a category button opens: a cream panel in a stepped art-deco
// frame, headed by the category's enamel plate on a sunburst, holding that
// category's cards only (never more than six, so it never scrolls). It
// unfolds from the button that opened it like an iris. Arrow keys move
// between its cards.

import type { GameData } from '../../game-data';
import { button, element, setTextIfChanged, setVisible } from '../dom/elements';
import { focusNeighbourFor } from '../dom/arrowKeyFocus';
import { glyph } from '../dom/glyphs';
import { KeyedList } from '../dom/KeyedList';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import { buildCategoryWords, buildMenuText } from '../text';
import type { BuildCategoryId } from './buildCatalogue';
import { createBuildItemCard, type BuildItemCardState } from './BuildItemCard';
import type { BuildCategoryState, BuildItemState } from './buildItemStates';

/** The tray's element id, which its category buttons name as what they control. */
export const buildTrayId = 'build-tray';

/** Up to three cards a row: four make a square, five or six two rows of three. */
const mostCardsInARow = 3;

export class BuildTray {
  readonly element = element('section', 'build-tray deco-frame');
  private readonly heading = element('h2', 'build-tray__heading enamel-plate');
  /** A rule about the island in view, such as having no storehouse yet. */
  private readonly islandNote = element('p', 'build-tray__note');
  private readonly cardGrid = element('div', 'build-tray__cards');
  private readonly cards: KeyedList<BuildItemCardState>;
  private shownCategory: BuildCategoryId | null = null;
  private shownItems: readonly BuildItemState[] = [];
  private explainedLockKey: string | null = null;

  constructor(
    data: GameData,
    /** Called when a card is pressed; a locked card also opens out to say which goal unlocks it. */
    private readonly onItemPressed: (itemState: BuildItemState) => void,
    close: () => void,
  ) {
    shieldMapFromPointerEvents(this.element);
    this.element.id = buildTrayId;
    this.element.dataset.testid = 'build-tray';
    this.element.setAttribute('role', 'group');
    this.element.hidden = true;
    const closeButton = button('build-tray__close', glyph('close'), close);
    closeButton.setAttribute('aria-label', buildMenuText.close);
    this.cards = new KeyedList(this.cardGrid, (card) => card.key, (card) =>
      createBuildItemCard(data, card.item, () => this.press(card.key)),
    );
    this.element.append(
      element('header', 'build-tray__header', element('span', 'build-tray__sunburst'), this.heading, closeButton),
      this.islandNote,
      this.cardGrid,
    );
    this.cardGrid.addEventListener('keydown', (event) => {
      if (focusNeighbourFor(event, this.cardButtons(), this.columns())) {
        event.preventDefault();
      }
    });
  }

  get category(): BuildCategoryId | null {
    return this.shownCategory;
  }

  /** Shows the category's cards; `rememberedKey` is the item last used from it. */
  show(category: BuildCategoryState, rememberedKey: string | null, islandNote: string | null): void {
    if (this.shownCategory !== category.id) {
      this.shownCategory = category.id;
      this.explainedLockKey = null;
      this.element.dataset.category = category.id;
      this.element.setAttribute('aria-label', buildCategoryWords[category.id].name);
      this.element.style.setProperty('--tray-columns', String(columnsFor(category.items.length)));
      // Restart the unfolding for the newly chosen category.
      this.element.classList.remove('is-unfolding');
      void this.element.offsetWidth;
      this.element.classList.add('is-unfolding');
    }
    this.shownItems = category.items;
    setTextIfChanged(this.heading, buildCategoryWords[category.id].name);
    setVisible(this.islandNote, islandNote !== null);
    setTextIfChanged(this.islandNote, islandNote ?? '');
    this.cards.update(
      category.items.map((itemState) => ({
        ...itemState,
        isRemembered: itemState.key === rememberedKey,
        isExplainingLock: itemState.key === this.explainedLockKey,
      })),
    );
    setVisible(this.element, true);
  }

  hide(): void {
    this.shownCategory = null;
    setVisible(this.element, false);
  }

  /** Where the tray unfolds from, in pixels from its own top left: the middle of the button that opened it. */
  unfoldFrom(left: number, top: number): void {
    this.element.style.setProperty('--unfold-x', `${Math.round(left)}px`);
    this.element.style.setProperty('--unfold-y', `${Math.round(top)}px`);
  }

  /** For a keyboard player who opened the tray: the next step's card, else the remembered one, else the first. */
  focusLikeliestCard(): void {
    const buttons = this.cardButtons();
    const likeliest = buttons.find((card) => card.classList.contains('is-recommended')) ?? buttons.find((card) => card.classList.contains('is-remembered')) ?? buttons[0];
    likeliest?.focus();
  }

  private press(key: string): void {
    const pressed = this.shownItems.find((itemState) => itemState.key === key);
    if (pressed === undefined) {
      return;
    }
    if (pressed.lockedNote !== null) {
      // The card opens out to say which goal unlocks it; the next refresh shows it.
      this.explainedLockKey = key;
    }
    this.onItemPressed(pressed);
  }

  private cardButtons(): HTMLButtonElement[] {
    return [...this.cardGrid.querySelectorAll<HTMLButtonElement>('.build-card')];
  }

  /** Cards in the first row, as laid out now: a landscape phone fits fewer than the tray asks for. */
  private columns(): number {
    const buttons = this.cardButtons();
    const firstRowTop = buttons[0]?.offsetTop;
    return buttons.filter((card) => card.offsetTop === firstRowTop).length || 1;
  }
}

function columnsFor(itemCount: number): number {
  return itemCount <= mostCardsInARow ? itemCount : Math.ceil(itemCount / 2);
}
