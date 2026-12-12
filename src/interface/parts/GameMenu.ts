// The game menu: back to the game, a new game (after confirmation), the
// settings card shared with the title screens (sound, graphics quality,
// reduce motion, reset progress), the way back to the main menu, a few
// words about the game, and the switch for the debug mode.

import { button, element } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { SettingsPanel } from '../frontEnd/parts/SettingsPanel';
import type { InterfaceContext } from '../InterfaceContext';
import { inGameFrontEndText, menuText, settingsText } from '../text';

/** The way back to the title screens (see src/launchGame.ts). */
export interface TitleScreenLinks {
  /** Saves, then shows the main menu. */
  returnToMainMenu(): void;
  /** Deletes the saved game, then shows the main menu. */
  resetProgress(): void;
}

/** The debug mode's switch (see src/debug/debugSwitch), as the menu needs it. */
export interface DebugModeToggle {
  readonly isOn: boolean;
  toggle(): void;
}

export class GameMenu {
  constructor(
    private readonly context: InterfaceContext,
    /** Starts a fresh world; the interface supplies how (normally by reloading the page). */
    private readonly startNewGame: () => void,
    private readonly debugMode?: DebugModeToggle,
    private readonly titleScreens?: TitleScreenLinks,
  ) {}

  open(): void {
    const modals = this.context.modals;
    modals.open({
      className: 'game-menu',
      children: [
        element('div', 'modal-heading', element('h2', 'modal-title', menuText.title), this.closeButton()),
        element(
          'div',
          'menu-actions',
          button('action-button is-primary', menuText.resume, () => modals.close()),
          button('action-button', menuText.newGame, () => void this.confirmNewGame()),
          button('action-button', settingsText.title, () => this.openSettings()),
          button('action-button', menuText.about, () => this.openAbout()),
          ...this.mainMenuButton(),
          ...this.debugModeButton(),
        ),
      ],
      onDismiss: () => modals.close(),
    });
  }

  private mainMenuButton(): HTMLButtonElement[] {
    const titleScreens = this.titleScreens;
    if (titleScreens === undefined) {
      return [];
    }
    const mainMenu = button('action-button', inGameFrontEndText.mainMenu, () => titleScreens.returnToMainMenu());
    mainMenu.dataset.testid = 'game-menu-main-menu';
    return [mainMenu];
  }

  private debugModeButton(): HTMLButtonElement[] {
    const debugMode = this.debugMode;
    if (debugMode === undefined) {
      return [];
    }
    const label = debugMode.isOn ? menuText.debugModeOff : menuText.debugModeOn;
    return [
      button('action-button', label, () => {
        this.context.modals.close();
        debugMode.toggle();
      }),
    ];
  }

  private closeButton(): HTMLButtonElement {
    const closeButton = button('round-button close-button', glyph('close'), () => this.context.modals.close());
    closeButton.setAttribute('aria-label', menuText.close);
    return closeButton;
  }

  private async confirmNewGame(): Promise<void> {
    const confirmed = await this.context.modals.confirm({
      title: menuText.newGameTitle,
      body: menuText.newGameBody,
      confirmLabel: menuText.newGameConfirm,
      cancelLabel: menuText.newGameCancel,
      isDestructive: true,
    });
    if (confirmed) {
      this.startNewGame();
    }
  }

  /** The settings card shared with the title screens; leaving it comes back to this menu. */
  private openSettings(): void {
    const modals = this.context.modals;
    const panel = new SettingsPanel({
      preferences: this.context.session.preferences,
      confirm: (request) => modals.confirm(request),
      resetProgress: () => (this.titleScreens === undefined ? this.startNewGame() : this.titleScreens.resetProgress()),
      hasProgress: () => true,
      leave: () => this.open(),
    });
    modals.open({ className: 'game-settings', children: [panel.element], onDismiss: () => modals.close() });
  }

  private openAbout(): void {
    const modals = this.context.modals;
    modals.open({
      className: 'about',
      children: [
        element('div', 'modal-heading', element('h2', 'modal-title', menuText.aboutTitle), this.closeButton()),
        element('p', 'modal-body', menuText.aboutBody),
        element('p', 'modal-footnote', menuText.aboutSeed(this.context.session.state.seed)),
        element('div', 'modal-actions', button('action-button is-primary', menuText.resume, () => modals.close())),
      ],
      onDismiss: () => modals.close(),
    });
  }
}
