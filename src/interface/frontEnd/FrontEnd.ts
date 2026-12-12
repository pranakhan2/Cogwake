// The title screens: takes over from the studio splash, loads the saved game
// and draws the backdrop behind it while it shows, then follows the boot
// flow (BootFlow.ts) through the main menu, the new-game screen and the
// settings until the player chooses a game, and hands over to it: the music
// fades, the menu dims, the backdrop is freed and the game appears. The
// guide's first-run welcome then greets a new player (see FirstRunHints).

import type { Preferences } from '../../session';
import { pickRandomSeed } from '../../session/startOptions';
import { element } from '../dom/elements';
import { ModalLayer } from '../parts/ModalLayer';
import '../styles/index.css';
import { BootFlow, minimumSplashMilliseconds, type GameStart } from './BootFlow';
import type { EntryOptions } from './entryOptions';
import { MenuBackdrop } from './MenuBackdrop';
import type { MenuMusic } from './music/MenuMusic';
import { preloadGameArt } from './preloadGameArt';
import { readSavedGame, type SavedGame } from './savedGame';
import type { StudioSplash } from './StudioSplash';
import './styles/frontEnd.css';
import { TitleScreens } from './TitleScreens';

/** The splash's logo takes this long to fade in; heavy loading waits until it has, so the fade stays smooth. */
const logoFadeInMilliseconds = 2700;
/** The menu dims over this long before the game is drawn up behind it. */
const handOverDimMilliseconds = 650;
/** And the game is revealed over this long. */
const handOverRevealMilliseconds = 900;

export interface TitleScreenOptions {
  readonly entry: EntryOptions;
  readonly splash: StudioSplash | null;
  readonly preferences: Preferences;
  readonly music: MenuMusic;
  /** Creates the chosen game and puts it on screen; `savedGame` is what the menu already read. */
  readonly startGame: (start: GameStart, savedGame: SavedGame) => void;
}

export function runTitleScreens(options: TitleScreenOptions): void {
  const { entry, splash, preferences } = options;
  const flow = new BootFlow({
    splashShownAt: splash?.shownAt ?? 0,
    minimumSplashMilliseconds: entry.skipsSplash ? 0 : minimumSplashMilliseconds,
    screenAfterSplash: entry.screenAfterSplash,
    pickSeed: pickRandomSeed,
  });
  const root = element('div', 'game-interface front-end');
  root.dataset.testid = 'title-screens';
  const modals = new ModalLayer();
  const backdrop = new MenuBackdrop(requireElement('world'), preferences.reducesMotion);
  let savedGame: SavedGame = { kind: 'none' };
  const screens = new TitleScreens(flow, preferences, modals, () => savedGame, {
    progressReset: () => {
      savedGame = { kind: 'none' };
    },
  });
  root.append(element('div', 'front-end__shade'), screens.element, modals.element);
  document.body.append(root);
  // Nothing shows under the splash until the flow leaves it.
  screens.show();
  followReduceMotion(preferences, backdrop);

  const handleKeys = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      modals.isOpen ? modals.dismiss() : flow.back();
    }
  };
  window.addEventListener('keydown', handleKeys);

  let hasLeftSplash = false;
  flow.changed.add(() => {
    if (!hasLeftSplash && flow.screen !== 'splash') {
      hasLeftSplash = true;
      void splash?.leave();
      root.classList.add('is-arriving');
    }
    if (flow.screen === 'playing') {
      window.removeEventListener('keydown', handleKeys);
      handOver(options, flow.gameStart, savedGame, root, backdrop);
      return;
    }
    screens.show();
  });

  const loadBehindTheSplash = () => {
    savedGame = readSavedGame();
    preloadGameArt();
    if (entry.screenAfterSplash !== 'worldFromAddress') {
      backdrop.show(savedGame.kind === 'game' ? savedGame.state : null);
    }
    flow.noteGameReady(savedGame.kind === 'game');
  };
  const sinceShown = performance.now() - (splash?.shownAt ?? 0);
  window.setTimeout(loadBehindTheSplash, entry.skipsSplash ? 0 : Math.max(0, logoFadeInMilliseconds - sinceShown));
  tickWhenTheSplashMayEnd(flow);
}

/**
 * Tells the flow when the splash's minimum time is up. A timer may fire a
 * fraction of a millisecond early on the page's clock, so it checks and
 * waits again rather than trusting one timer.
 */
function tickWhenTheSplashMayEnd(flow: BootFlow): void {
  const now = performance.now();
  if (now >= flow.splashMayEndAt) {
    flow.clockTicked(now);
    return;
  }
  window.setTimeout(() => tickWhenTheSplashMayEnd(flow), Math.ceil(flow.splashMayEndAt - now));
}

/** The music fades, the menu dims to dark, the game is drawn up, then revealed. */
function handOver(options: TitleScreenOptions, start: GameStart | null, savedGame: SavedGame, root: HTMLElement, backdrop: MenuBackdrop): void {
  options.music.fadeOutAndStop();
  root.classList.add('is-handing-over');
  window.setTimeout(() => {
    backdrop.dispose();
    if (start !== null) {
      options.startGame(start, savedGame);
    }
    root.classList.add('is-revealing');
    window.setTimeout(() => root.remove(), handOverRevealMilliseconds);
  }, handOverDimMilliseconds);
}

function followReduceMotion(preferences: Preferences, backdrop: MenuBackdrop): void {
  const apply = () => {
    document.documentElement.classList.toggle('reduces-motion', preferences.reducesMotion);
    backdrop.setReducesMotion(preferences.reducesMotion);
  };
  apply();
  preferences.motionChanged.add(apply);
}

function requireElement(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (found === null) {
    throw new Error(`index.html has no element with id "${id}"`);
  }
  return found;
}
