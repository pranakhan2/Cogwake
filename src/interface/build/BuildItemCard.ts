// One card in a build tray: the item's picture in a brass roundel, its name,
// its price as resource tokens (red where the stores fall short, with what
// is missing), one short line on what it does and, for a building, its key
// figure. A locked card stays quiet with a padlock and says which goal opens
// it when tapped; the goal card's next step wears a ribbon, and the item last
// used from this tray a small tag.

import type { GameData, ResourceKind } from '../../game-data';
import { costChips } from '../dom/costChips';
import { button, element, replaceChildrenIfChanged, setAttributeIfChanged, setTextIfChanged, setVisible, type Child } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import type { KeyedRow } from '../dom/KeyedList';
import { describeAmounts } from '../queries/affordability';
import { buildDockText, buildMenuText, toolCardText } from '../text';
import type { BuildItem } from './buildCatalogue';
import { itemPicture } from './buildEmblems';
import { keyFiguresOf, priceOf, wordsFor, type ItemPrice } from './buildItemFigures';
import type { BuildItemState } from './buildItemStates';

export interface BuildItemCardState extends BuildItemState {
  /** The item last used from this tray, which a quick second tap on the category takes up again. */
  readonly isRemembered: boolean;
  /** A locked card the player tapped: it shows which goal opens it. */
  readonly isExplainingLock: boolean;
}

export function createBuildItemCard(data: GameData, item: BuildItem, onPress: () => void): KeyedRow<BuildItemCardState> {
  const words = wordsFor(item, data);
  const price = priceOf(item, data);
  const figures = keyFiguresOf(item, data);
  const priceRow = element('span', 'build-card__price');
  const note = element('span', 'build-card__note');
  note.setAttribute('aria-live', 'polite');
  const ribbon = element('span', 'build-card__ribbon enamel-plate enamel-plate--patina', buildMenuText.nextStep);
  const rememberedTag = element('span', 'build-card__remembered', buildDockText.lastUsed);
  const lockBadge = element('span', 'build-card__lock', glyph('lock'));
  const card = button(
    'build-card',
    [
      ribbon,
      rememberedTag,
      lockBadge,
      element('span', 'build-card__emblem brass-roundel', itemPicture(item)),
      element(
        'span',
        'build-card__words',
        element('span', 'build-card__name', words.name),
        priceRow,
        element('span', 'build-card__line', words.line),
        ...(figures.length === 0 ? [] : [figureLine(figures)]),
        note,
      ),
    ],
    onPress,
  );
  markItem(card, item);
  card.classList.toggle('has-figure', figures.length > 0);
  return {
    element: card,
    update: (cardState) => {
      const isLocked = cardState.lockedNote !== null;
      const isBlocked = cardState.unavailableNote !== null;
      const isShort = cardState.missing.length > 0;
      card.classList.toggle('is-locked', isLocked);
      card.classList.toggle('is-unavailable', isBlocked);
      card.classList.toggle('is-unaffordable', isShort);
      card.classList.toggle('is-recommended', cardState.isNextStep);
      card.classList.toggle('is-remembered', cardState.isRemembered);
      setAttributeIfChanged(card, 'aria-disabled', String(isLocked || isBlocked || isShort));
      setVisible(ribbon, cardState.isNextStep);
      setVisible(rememberedTag, cardState.isRemembered && !cardState.isNextStep);
      setVisible(lockBadge, isLocked);
      const noteText = cardState.lockedNote ?? cardState.unavailableNote ?? (isShort ? buildMenuText.missing(describeAmounts(cardState.missing, data)) : '');
      setTextIfChanged(note, noteText);
      setVisible(note, noteText !== '' && (!isLocked || cardState.isExplainingLock));
      const missingResources = new Set(cardState.missing.map((entry) => entry.resource));
      replaceChildrenIfChanged(priceRow, [...missingResources].join(','), () => priceChildren(price, data, missingResources));
    },
  };
}

/** Data attributes the smoke test and screenshots find cards by. */
function markItem(card: HTMLElement, item: BuildItem): void {
  if (item.kind === 'building') {
    card.dataset.buildingKind = item.buildingKind;
  } else if (item.kind === 'transportTool') {
    card.dataset.transportTool = item.tool;
  } else {
    card.dataset.seaRoute = item.vessel;
  }
}

function priceChildren(price: ItemPrice, data: GameData, shortOf: ReadonlySet<ResourceKind>): Child[] {
  const tokens = costChips(price.amounts, data, shortOf);
  tokens.forEach((token) => token.classList.add('resource-token'));
  switch (price.unit) {
    case 'once':
      return tokens;
    case 'perTile':
      return [...tokens, element('span', 'build-card__unit', toolCardText.perTile)];
    case 'from':
      return [element('span', 'build-card__unit', toolCardText.from), ...tokens];
    case 'free':
      return [element('span', 'build-card__unit', buildMenuText.free)];
    case 'refund':
      return [element('span', 'build-card__unit', toolCardText.refund)];
  }
}

/** The figures in one line; the spaces between them are where it may wrap. */
function figureLine(figures: readonly string[]): HTMLElement {
  const parts = figures.flatMap((figure, index): Child[] => [...(index > 0 ? [' '] : []), element('span', 'build-card__figure-part', figure)]);
  return element('span', 'build-card__figure', ...parts);
}
