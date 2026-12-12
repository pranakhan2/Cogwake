// Puts a game on screen once the title screens (or a development address)
// have chosen it: creates its session, the world view in the full-window
// container, the interface over it, the sound switch (sound loads on the
// first touch, click or key) and the debug mode's switch (the debug mode
// itself loads only when switched on). The in-game menu's "Main menu" and
// "New game" lead back to the title screens by reloading the page there.

import { installSoundSwitch } from './audio/soundSwitch';
import { installDebugSwitch } from './debug/debugSwitch';
import { createStandInWorldView } from './interface/development/standInWorldView';
import type { GameStart } from './interface/frontEnd/BootFlow';
import { titleScreenAddress } from './interface/frontEnd/entryOptions';
import type { SavedGame } from './interface/frontEnd/savedGame';
import { mountInterface, type GameInterface } from './interface';
import { createWorldView, type WorldView } from './presentation';
import { continueSavedGame, readStartOptions, startGameSession, startNewGameSession, type GameSession } from './session';

interface CreatedWorld {
  readonly kind: 'real' | 'standIn';
  /** Null for the stand-in, which has no camera to move. */
  readonly worldView: WorldView | null;
}

/** The game the player chose on the title screens; `savedGame` is the save the menu already read. */
export function launchChosenGame(start: GameStart, savedGame: SavedGame): void {
  void launchGame(sessionFor(start, savedGame));
}

/**
 * In development, `?preview=fresh` or `?preview=established` opens a
 * ready-made world, and `?scenario=showcase` the 3D showcase world, with no
 * title screens. A production build never comes here.
 */
export async function launchDevelopmentWorld(): Promise<void> {
  const startOptions = readStartOptions();
  const previewName = new URLSearchParams(window.location.search).get('preview');
  const previews = await import('./interface/development/previewWorlds');
  if (previews.isPreviewWorldName(previewName)) {
    await launchGame(previews.createPreviewSession(previewName));
  } else if (startOptions.scenario === 'showcase') {
    const showcase = await import('./interface/development/showcaseSession');
    await launchGame(showcase.createShowcaseSession(startOptions.requestedSeed));
  } else {
    await launchGame(startGameSession(startOptions));
  }
}

function sessionFor(start: GameStart, savedGame: SavedGame): GameSession {
  switch (start.kind) {
    case 'continueSavedGame':
      return savedGame.kind === 'game' ? continueSavedGame(savedGame.state) : startGameSession(readStartOptions());
    case 'newGame':
      return startNewGameSession(start.seed, start.complexity);
    case 'worldFromAddress':
      return startGameSession(readStartOptions());
  }
}

async function launchGame(session: GameSession): Promise<void> {
  const world = createWorld(requireElement('world'), session);
  const sound = installSoundSwitch({ session, worldView: world.worldView, worldElement: requireElement('world') });
  const debugMode = installDebugSwitch({ session, worldView: world.worldView, sound });
  const gameInterface = mountInterface(requireElement('interface'), session, {
    debugMode,
    startNewGame: () => goToTitleScreens(session, 'newGame'),
    titleScreens: {
      returnToMainMenu: () => goToTitleScreens(session, 'mainMenu'),
      resetProgress: () => {
        session.abandonWithoutSaving();
        goToTitleScreens(session, 'mainMenu');
      },
    },
    focusCameraOn: (tile) => world.worldView?.focusOnTile(tile),
    markForAttention: (buildingIds) => world.worldView?.setAttentionMarkers(buildingIds),
    transportTools: world.worldView?.transportTools,
  });
  sound.connectInterface({
    root: gameInterface.element,
    currentAdviceId: () => gameInterface.context.guide.advice.id,
    drawingTools: gameInterface.context.transport.isAvailable ? gameInterface.context.transport : null,
  });
  if (import.meta.env.DEV) {
    await installDevelopmentHooks(gameInterface, world);
  }
}

/**
 * The 3D world view drives the session's clock (it calls `advanceFrame` every
 * frame). Without WebGL the game still runs, over a plain sea, so the player
 * is never left with a blank page.
 */
function createWorld(container: HTMLElement, session: GameSession): CreatedWorld {
  try {
    const worldView = createWorldView(container, session, session.interaction);
    const preferences = session.preferences;
    worldView.setQualityPreference(preferences.quality);
    preferences.qualityChanged.add(() => worldView.setQualityPreference(preferences.quality));
    return { kind: 'real', worldView };
  } catch (problem) {
    console.warn('The 3D world could not start; showing a plain sea instead.', problem);
    container.replaceChildren();
    createStandInWorldView(container, session);
    return { kind: 'standIn', worldView: null };
  }
}

/**
 * Saves (unless the game was just abandoned) and reloads the page on the
 * title screens. A fresh page is the simplest way to be sure nothing of
 * this game, its listeners or its GPU memory, lingers behind the menu.
 */
function goToTitleScreens(session: GameSession, screen: 'mainMenu' | 'newGame'): void {
  session.saveNow();
  window.location.replace(titleScreenAddress(screen));
}

async function installDevelopmentHooks(gameInterface: GameInterface, world: CreatedWorld): Promise<void> {
  const hooks = await import('./interface/development/developmentHooks');
  hooks.installDevelopmentHooks(gameInterface, world.kind, world.worldView);
}

function requireElement(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (found === null) {
    throw new Error(`index.html has no element with id "${id}"`);
  }
  return found;
}
