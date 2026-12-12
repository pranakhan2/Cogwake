// The new-game screen: the three complexity levels as cards to choose from
// (a radio group: arrow keys move between them), each with its name, two
// lines on how it feels and what it changes; the island's seed with
// "Another island"; and Start and Back.

import { complexityLevels, type ComplexityLevel } from '../../../game-data/complexity';
import { button, element } from '../../dom/elements';
import { complexityWords, newGameText } from '../../text';

export interface NewGameActions {
  chooseComplexity(level: ComplexityLevel): void;
  chooseAnotherIsland(): void;
  start(): void;
  back(): void;
}

export class NewGameScreen {
  readonly element: HTMLElement;
  readonly startButton: HTMLButtonElement;
  private readonly cards: ReadonlyMap<ComplexityLevel, HTMLButtonElement>;
  private readonly seedLabel = element('span', 'new-game__seed-label');

  constructor(private readonly actions: NewGameActions) {
    const cards = new Map(complexityLevels.map((level) => [level, this.card(level)] as const));
    this.cards = cards;
    const cardGroup = element('div', 'new-game__cards', ...cards.values());
    cardGroup.setAttribute('role', 'radiogroup');
    cardGroup.setAttribute('aria-label', newGameText.levelsLabel);
    cardGroup.addEventListener('keydown', (event) => this.moveWithArrowKeys(event));

    const anotherIsland = button('text-button new-game__reroll', newGameText.anotherIsland, () => actions.chooseAnotherIsland());
    anotherIsland.dataset.testid = 'another-island';
    this.startButton = button('title-button is-primary new-game__start', newGameText.start, () => actions.start());
    this.startButton.dataset.testid = 'start-game';
    const backButton = button('title-button new-game__back', newGameText.back, () => actions.back());
    backButton.dataset.testid = 'new-game-back';

    this.element = element(
      'section',
      'front-end__screen new-game panel',
      element('h2', 'new-game__title', newGameText.title),
      element('p', 'new-game__subtitle', newGameText.subtitle),
      cardGroup,
      element('div', 'new-game__seed', this.seedLabel, anotherIsland),
      element('div', 'new-game__actions', backButton, this.startButton),
    );
    this.element.setAttribute('aria-label', newGameText.title);
  }

  show(level: ComplexityLevel, seed: number): void {
    for (const [cardLevel, card] of this.cards) {
      const isChosen = cardLevel === level;
      card.setAttribute('aria-checked', String(isChosen));
      // Only the chosen card is in the Tab order; arrows move within the group.
      card.tabIndex = isChosen ? 0 : -1;
    }
    this.seedLabel.textContent = newGameText.seed(seed);
  }

  /** Where keyboard focus goes when the screen appears: the chosen card. */
  get chosenCard(): HTMLButtonElement | null {
    return this.element.querySelector('.complexity-card[aria-checked="true"]');
  }

  private card(level: ComplexityLevel): HTMLButtonElement {
    const words = complexityWords[level];
    const changes = element('ul', 'complexity-card__changes', ...words.changes.map((change) => element('li', '', change)));
    const card = button(
      `complexity-card complexity-card--${level}`,
      [element('span', 'complexity-card__name', words.name), element('span', 'complexity-card__description', words.description), changes],
      () => this.actions.chooseComplexity(level),
    );
    card.setAttribute('role', 'radio');
    card.dataset.complexity = level;
    return card;
  }

  private moveWithArrowKeys(event: KeyboardEvent): void {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    const levels = [...this.cards.keys()];
    const current = levels.findIndex((level) => this.cards.get(level)?.getAttribute('aria-checked') === 'true');
    const next = levels[(current + step + levels.length) % levels.length];
    if (next !== undefined) {
      this.actions.chooseComplexity(next);
      this.cards.get(next)?.focus();
    }
  }
}
