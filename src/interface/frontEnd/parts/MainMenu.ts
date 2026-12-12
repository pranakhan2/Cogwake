// The main menu: the wordmark, then Continue (only with a saved game; it is
// the first and primary button, with a line saying where the player left
// off), New game and Settings, and the studio's and the music's credits at the foot.

import { button, element } from '../../dom/elements';
import { complexityWords, mainMenuText } from '../../text';
import type { SavedGame } from '../savedGame';
import { menuThemeCredit } from '../music/menuTheme';
import { createWordmark } from './Wordmark';

export interface MainMenuActions {
  continueSavedGame(): void;
  newGame(): void;
  openSettings(): void;
}

export class MainMenu {
  readonly element: HTMLElement;
  private readonly continueSlot = element('div', 'main-menu__continue-slot');

  constructor(private readonly actions: MainMenuActions) {
    this.element = element(
      'div',
      'front-end__screen main-menu',
      createWordmark(),
      element(
        'nav',
        'main-menu__buttons',
        this.continueSlot,
        this.menuButton(mainMenuText.newGame, 'new-game', () => actions.newGame()),
        this.menuButton(mainMenuText.settings, 'settings', () => actions.openSettings()),
      ),
      element('footer', 'main-menu__credits', element('p', 'main-menu__credit', mainMenuText.credit), element('p', 'main-menu__music-credit', menuThemeCredit)),
    );
    this.element.setAttribute('aria-label', mainMenuText.tagline);
  }

  /** Shows Continue for a saved game, or takes it away (after a reset). */
  showSavedGame(savedGame: SavedGame): void {
    if (savedGame.kind !== 'game') {
      this.continueSlot.replaceChildren();
      return;
    }
    const continueButton = this.menuButton(mainMenuText.continue, 'continue', () => this.actions.continueSavedGame(), true);
    const line = element('span', 'main-menu__saved-line', savedGame.description);
    const level = element('span', 'main-menu__saved-level', complexityWords[savedGame.complexity].name);
    continueButton.append(element('span', 'main-menu__saved', level, line));
    this.continueSlot.replaceChildren(continueButton);
  }

  /** The first button: where keyboard focus goes when the menu appears. */
  get firstButton(): HTMLButtonElement | null {
    return this.element.querySelector('button');
  }

  private menuButton(label: string, testId: string, onPress: () => void, isPrimary = false): HTMLButtonElement {
    const created = button(`menu-button${isPrimary ? ' is-primary' : ''}`, element('span', 'menu-button__label', label), onPress);
    created.dataset.testid = `menu-${testId}`;
    return created;
  }
}
