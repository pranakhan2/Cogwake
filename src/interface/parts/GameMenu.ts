// The game menu: back to the game, a new game (after confirmation), the
// graphics quality setting, the shared settings card (sound on and off and
// the volumes, among others), a few words about the game, and the switch for
// the debug mode.

import { qualityPreferences } from '../../session';
import { button, element } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { SettingsPanel } from '../frontEnd/parts/SettingsPanel';
import type { InterfaceContext } from '../InterfaceContext';
import { menuText, qualityNames, settingsText } from '../text';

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
  ) {}

  open(): void {
    const modals = this.context.modals;
    modals.open({
      className: 'game-menu',
      children: [
        element('div', 'modal-heading', element('h2', 'modal-title', menuText.title), this.closeButton()),
        element('div', 'menu-section', element('h3', 'menu-label', menuText.quality), this.qualityChoice()),
        element(
          'div',
          'menu-actions',
          button('action-button is-primary', menuText.resume, () => modals.close()),
          button('action-button', menuText.newGame, () => void this.confirmNewGame()),
          button('action-button', settingsText.title, () => this.openSettings()),
          button('action-button', menuText.about, () => this.openAbout()),
          ...this.debugModeButton(),
        ),
      ],
      onDismiss: () => modals.close(),
    });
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

  private qualityChoice(): HTMLElement {
    const preferences = this.context.session.preferences;
    const group = element('div', 'segmented');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', menuText.quality);
    const choiceButtons = qualityPreferences.map((quality) => {
      const choice = button('segmented__option', qualityNames[quality], () => {
        preferences.setQuality(quality);
        for (const [index, other] of choiceButtons.entries()) {
          other.setAttribute('aria-checked', String(qualityPreferences[index] === quality));
        }
      });
      choice.setAttribute('role', 'radio');
      choice.setAttribute('aria-checked', String(preferences.quality === quality));
      return choice;
    });
    group.append(...choiceButtons);
    return group;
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
      resetProgress: () => this.startNewGame(),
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
