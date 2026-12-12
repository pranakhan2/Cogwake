// The order of the title screens: the splash stays its minimum time (taps
// or not) and until the game has loaded, then the main menu; Continue only
// with a save; New game asks before replacing one; the new-game screen
// chooses a level and an island; Back returns to the menu.

import { describe, expect, it } from 'vitest';
import { BootFlow, minimumSplashMilliseconds, type BootFlowOptions } from '../../src/interface/frontEnd/BootFlow';

const shownAt = 100;

function flowWith(options: Partial<BootFlowOptions> = {}): BootFlow {
  let nextSeed = 41;
  return new BootFlow({
    splashShownAt: shownAt,
    minimumSplashMilliseconds,
    screenAfterSplash: 'mainMenu',
    pickSeed: () => (nextSeed += 1),
    ...options,
  });
}

/** A flow already on the main menu, with or without a saved game. */
function onTheMainMenu(hasSavedGame: boolean): BootFlow {
  const flow = flowWith();
  flow.noteGameReady(hasSavedGame);
  flow.clockTicked(shownAt + minimumSplashMilliseconds);
  return flow;
}

describe('the studio splash', () => {
  it('shows for its whole minimum time even when the game is ready at once', () => {
    const flow = flowWith();
    flow.noteGameReady(false);
    flow.clockTicked(shownAt + 7500);
    expect(flow.screen).toBe('splash');
    flow.clockTicked(shownAt + minimumSplashMilliseconds);
    expect(flow.screen).toBe('mainMenu');
  });

  it('is at least eight seconds long', () => {
    expect(minimumSplashMilliseconds).toBeGreaterThanOrEqual(8000);
  });

  it('waits for the game to load when loading takes longer than the minimum', () => {
    const flow = flowWith();
    flow.clockTicked(shownAt + 20000);
    expect(flow.screen).toBe('splash');
    flow.noteGameReady(false);
    expect(flow.screen).toBe('mainMenu');
  });

  it('cannot be skipped by menu choices made during it', () => {
    const flow = flowWith();
    flow.chooseNewGame();
    flow.openSettings();
    flow.chooseContinue();
    expect(flow.screen).toBe('splash');
  });

  it('is skipped when the address asks, once the game is ready', () => {
    const flow = flowWith({ minimumSplashMilliseconds: 0 });
    expect(flow.screen).toBe('splash');
    flow.noteGameReady(false);
    expect(flow.screen).toBe('mainMenu');
  });

  it('leads straight into the world the address names', () => {
    const flow = flowWith({ screenAfterSplash: 'worldFromAddress' });
    flow.noteGameReady(true);
    flow.clockTicked(shownAt + minimumSplashMilliseconds);
    expect(flow.screen).toBe('playing');
    expect(flow.gameStart).toEqual({ kind: 'worldFromAddress' });
  });

  it('leads to the new-game screen when the in-game "New game" asked for it', () => {
    const flow = flowWith({ screenAfterSplash: 'newGame', minimumSplashMilliseconds: 0 });
    flow.noteGameReady(true);
    expect(flow.screen).toBe('newGame');
  });
});

describe('the main menu', () => {
  it('offers Continue only with a saved game', () => {
    const withoutSave = onTheMainMenu(false);
    expect(withoutSave.hasSavedGame).toBe(false);
    withoutSave.chooseContinue();
    expect(withoutSave.screen).toBe('mainMenu');

    const withSave = onTheMainMenu(true);
    withSave.chooseContinue();
    expect(withSave.screen).toBe('playing');
    expect(withSave.gameStart).toEqual({ kind: 'continueSavedGame' });
  });

  it('goes straight to the new-game screen without a saved game', () => {
    const flow = onTheMainMenu(false);
    flow.chooseNewGame();
    expect(flow.screen).toBe('newGame');
  });

  it('asks before a new game replaces the saved one', () => {
    const flow = onTheMainMenu(true);
    flow.chooseNewGame();
    expect(flow.screen).toBe('replaceSaveQuestion');
    flow.answerReplaceSave(false);
    expect(flow.screen).toBe('mainMenu');
    flow.chooseNewGame();
    flow.answerReplaceSave(true);
    expect(flow.screen).toBe('newGame');
  });

  it('opens the settings, and Back returns to the menu', () => {
    const flow = onTheMainMenu(false);
    flow.openSettings();
    expect(flow.screen).toBe('settings');
    flow.back();
    expect(flow.screen).toBe('mainMenu');
  });

  it('forgets the saved game after a reset', () => {
    const flow = onTheMainMenu(true);
    flow.forgetSavedGame();
    flow.chooseContinue();
    expect(flow.screen).toBe('mainMenu');
    flow.chooseNewGame();
    expect(flow.screen).toBe('newGame');
  });
});

describe('the new-game screen', () => {
  it('starts at Steady and starts the game with the chosen level and island', () => {
    const flow = onTheMainMenu(false);
    flow.chooseNewGame();
    expect(flow.complexity).toBe('steady');
    flow.chooseComplexity('intricate');
    const firstSeed = flow.seed;
    flow.chooseAnotherIsland();
    expect(flow.seed).not.toBe(firstSeed);
    flow.startNewGame();
    expect(flow.screen).toBe('playing');
    expect(flow.gameStart).toEqual({ kind: 'newGame', complexity: 'intricate', seed: flow.seed });
  });

  it('Back returns to the main menu without starting anything', () => {
    const flow = onTheMainMenu(true);
    flow.chooseNewGame();
    flow.answerReplaceSave(true);
    flow.back();
    expect(flow.screen).toBe('mainMenu');
    expect(flow.gameStart).toBeNull();
  });
});
