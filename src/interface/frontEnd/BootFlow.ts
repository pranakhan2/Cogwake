// The order of the title screens, as plain logic with no DOM, so it can be
// tested with a fake clock: the studio splash for at least its minimum time
// (and until the game has loaded behind it), then the main menu, from which
// the player continues the saved game, chooses a new game's complexity and
// island, or opens the settings. It ends once a game has been chosen;
// FrontEnd.ts shows whichever screen it names.

import { defaultComplexityLevel, type ComplexityLevel } from '../../game-data/complexity';
import { Signal } from '../../session/Signal';

/** The user asked for the studio's logo to show at least this long, taps or not. */
export const minimumSplashMilliseconds = 8000;

export type BootScreen = 'splash' | 'mainMenu' | 'replaceSaveQuestion' | 'newGame' | 'settings' | 'playing';

/** The game the player chose; the flow ends here. */
export type GameStart =
  | { readonly kind: 'continueSavedGame' }
  | { readonly kind: 'newGame'; readonly complexity: ComplexityLevel; readonly seed: number }
  /** The world the page address names (`?seed=`), which skips the menu. */
  | { readonly kind: 'worldFromAddress' };

export interface BootFlowOptions {
  /** When the splash first showed, on the same clock as `clockTicked`. */
  readonly splashShownAt: number;
  /** Zero when the address asks to skip the splash. */
  readonly minimumSplashMilliseconds: number;
  /** After the splash: the main menu, or straight to the new-game screen (the in-game "New game"). */
  readonly screenAfterSplash: 'mainMenu' | 'newGame' | 'worldFromAddress';
  /** Draws a seed for a new island; random in the game, fixed in tests. */
  readonly pickSeed: () => number;
}

export class BootFlow {
  /** Emitted after every change of screen or choice. */
  readonly changed = new Signal();

  private currentScreen: BootScreen = 'splash';
  private isGameReady = false;
  private splashTimeIsUp: boolean;
  private savedGameExists = false;
  private chosenComplexity: ComplexityLevel = defaultComplexityLevel;
  private chosenSeed: number;
  private chosenStart: GameStart | null = null;

  constructor(private readonly options: BootFlowOptions) {
    this.splashTimeIsUp = options.minimumSplashMilliseconds <= 0;
    this.chosenSeed = options.pickSeed();
  }

  get screen(): BootScreen {
    return this.currentScreen;
  }

  get hasSavedGame(): boolean {
    return this.savedGameExists;
  }

  get complexity(): ComplexityLevel {
    return this.chosenComplexity;
  }

  get seed(): number {
    return this.chosenSeed;
  }

  /** Set once the screen is `playing`. */
  get gameStart(): GameStart | null {
    return this.chosenStart;
  }

  /** When the splash may end, on the clock `clockTicked` uses. */
  get splashMayEndAt(): number {
    return this.options.splashShownAt + this.options.minimumSplashMilliseconds;
  }

  /** The game's code, art and saved game have loaded behind the splash. */
  noteGameReady(hasSavedGame: boolean): void {
    this.isGameReady = true;
    this.savedGameExists = hasSavedGame;
    this.leaveTheSplashIfDue();
  }

  /** Time has passed; `now` is on the same clock as `splashShownAt`. */
  clockTicked(now: number): void {
    if (now >= this.splashMayEndAt) {
      this.splashTimeIsUp = true;
    }
    this.leaveTheSplashIfDue();
  }

  chooseContinue(): void {
    if (this.currentScreen === 'mainMenu' && this.savedGameExists) {
      this.play({ kind: 'continueSavedGame' });
    }
  }

  /** With a saved game, asks first: the new game will replace it. */
  chooseNewGame(): void {
    if (this.currentScreen === 'mainMenu') {
      this.show(this.savedGameExists ? 'replaceSaveQuestion' : 'newGame');
    }
  }

  answerReplaceSave(replace: boolean): void {
    if (this.currentScreen === 'replaceSaveQuestion') {
      this.show(replace ? 'newGame' : 'mainMenu');
    }
  }

  chooseComplexity(level: ComplexityLevel): void {
    if (this.currentScreen === 'newGame' && level !== this.chosenComplexity) {
      this.chosenComplexity = level;
      this.changed.emit();
    }
  }

  chooseAnotherIsland(): void {
    if (this.currentScreen === 'newGame') {
      this.chosenSeed = this.options.pickSeed();
      this.changed.emit();
    }
  }

  startNewGame(): void {
    if (this.currentScreen === 'newGame') {
      this.play({ kind: 'newGame', complexity: this.chosenComplexity, seed: this.chosenSeed });
    }
  }

  openSettings(): void {
    if (this.currentScreen === 'mainMenu') {
      this.show('settings');
    }
  }

  /** Back (or Escape) from any screen over the main menu returns to it. */
  back(): void {
    if (this.currentScreen === 'newGame' || this.currentScreen === 'settings' || this.currentScreen === 'replaceSaveQuestion') {
      this.show('mainMenu');
    }
  }

  /** After "Reset progress": there is nothing left to continue. */
  forgetSavedGame(): void {
    if (this.savedGameExists) {
      this.savedGameExists = false;
      this.changed.emit();
    }
  }

  private leaveTheSplashIfDue(): void {
    if (this.currentScreen !== 'splash' || !this.isGameReady || !this.splashTimeIsUp) {
      return;
    }
    const next = this.options.screenAfterSplash;
    if (next === 'worldFromAddress') {
      this.play({ kind: 'worldFromAddress' });
    } else {
      this.show(next);
    }
  }

  private play(start: GameStart): void {
    this.chosenStart = start;
    this.show('playing');
  }

  private show(screen: BootScreen): void {
    this.currentScreen = screen;
    this.changed.emit();
  }
}
