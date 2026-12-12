// Shows the screen the boot flow names (main menu, new game, settings) and
// asks its questions (replace the saved game?), moving keyboard focus to the
// first control of each screen as it appears. A save too old to convert is
// explained once, kindly, the first time the main menu shows.

import { deleteAutosave, type Preferences } from '../../session';
import { button, element } from '../dom/elements';
import type { ModalLayer } from '../parts/ModalLayer';
import { mainMenuText } from '../text';
import type { BootFlow, BootScreen } from './BootFlow';
import { MainMenu } from './parts/MainMenu';
import { NewGameScreen } from './parts/NewGameScreen';
import { SettingsPanel } from './parts/SettingsPanel';
import type { SavedGame } from './savedGame';

export interface TitleScreenEvents {
  /** The saved game was deleted from the settings. */
  progressReset(): void;
}

export class TitleScreens {
  readonly element = element('div', 'front-end__screens');
  private readonly mainMenu: MainMenu;
  private readonly newGame: NewGameScreen;
  private readonly settings: HTMLElement;
  private shownScreen: BootScreen | null = null;
  private hasExplainedAnOldSave = false;

  constructor(
    private readonly flow: BootFlow,
    preferences: Preferences,
    private readonly modals: ModalLayer,
    private readonly savedGame: () => SavedGame,
    events: TitleScreenEvents,
  ) {
    this.mainMenu = new MainMenu({
      continueSavedGame: () => flow.chooseContinue(),
      newGame: () => flow.chooseNewGame(),
      openSettings: () => flow.openSettings(),
    });
    this.newGame = new NewGameScreen({
      chooseComplexity: (level) => flow.chooseComplexity(level),
      chooseAnotherIsland: () => flow.chooseAnotherIsland(),
      start: () => flow.startNewGame(),
      back: () => flow.back(),
    });
    const settingsPanel = new SettingsPanel({
      preferences,
      confirm: (request) => modals.confirm(request),
      hasProgress: () => this.savedGame().kind === 'game',
      resetProgress: () => {
        deleteAutosave();
        events.progressReset();
        flow.forgetSavedGame();
        this.mainMenu.showSavedGame({ kind: 'none' });
      },
      leave: () => flow.back(),
    });
    this.settings = element('div', 'front-end__screen front-end__settings modal-card', settingsPanel.element);
    this.element.append(this.mainMenu.element, this.newGame.element, this.settings);
  }

  /** Brings the screens in line with the flow; call after every change. */
  show(): void {
    const screen = this.flow.screen;
    const showsMainMenu = screen === 'mainMenu' || screen === 'replaceSaveQuestion';
    this.mainMenu.element.hidden = !showsMainMenu;
    this.newGame.element.hidden = screen !== 'newGame';
    this.settings.hidden = screen !== 'settings';
    this.newGame.show(this.flow.complexity, this.flow.seed);
    if (screen === this.shownScreen || screen === 'splash') {
      return;
    }
    const previous = this.shownScreen;
    this.shownScreen = screen;
    if (screen === 'mainMenu' && previous === null) {
      this.mainMenu.showSavedGame(this.savedGame());
      this.explainAnOldSaveOnce();
    }
    if (screen === 'replaceSaveQuestion') {
      void this.askToReplaceTheSave();
    }
    this.focusFirstControl(screen);
  }

  private async askToReplaceTheSave(): Promise<void> {
    const replace = await this.modals.confirm({
      title: mainMenuText.replaceSaveTitle,
      body: mainMenuText.replaceSaveBody,
      confirmLabel: mainMenuText.replaceSaveConfirm,
      cancelLabel: mainMenuText.replaceSaveCancel,
      isDestructive: true,
    });
    this.flow.answerReplaceSave(replace);
  }

  private explainAnOldSaveOnce(): void {
    if (this.hasExplainedAnOldSave || this.savedGame().kind !== 'tooOldToConvert') {
      return;
    }
    this.hasExplainedAnOldSave = true;
    const close = () => this.modals.close();
    this.modals.open({
      className: 'confirmation',
      children: [
        element('h2', 'modal-title', mainMenuText.saveTooOldTitle),
        element('p', 'modal-body', mainMenuText.saveTooOldBody),
        element('div', 'modal-actions', button('action-button is-primary', mainMenuText.saveTooOldButton, close)),
      ],
      onDismiss: close,
    });
  }

  private focusFirstControl(screen: BootScreen): void {
    if (this.modals.isOpen) {
      return;
    }
    const target = screen === 'newGame' ? this.newGame.chosenCard : screen === 'settings' ? this.settings.querySelector('button, input') : this.mainMenu.firstButton;
    if (target instanceof HTMLElement) {
      target.focus({ preventScroll: true });
    }
  }
}
