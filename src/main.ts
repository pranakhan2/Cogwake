// Boots the game in the browser: starts the session (the autosave, or a new
// world from `?seed=` or a random seed), creates the world view in the
// full-window container, and mounts the interface over it.

import { createStandInWorldView } from './interface/development/standInWorldView';
import { mountInterface, type GameInterface } from './interface';
import { createWorldView } from './presentation';
import { readStartOptions, startGameSession, type GameSession } from './session';

type WorldViewKind = 'real' | 'standIn';

async function boot(): Promise<void> {
  const session = await startSession();
  const worldViewKind = createWorld(requireElement('world'), session);
  const gameInterface = mountInterface(requireElement('interface'), session, { startNewGame: () => startNewGame(session) });
  if (import.meta.env.DEV) {
    await installDevelopmentHooks(gameInterface, worldViewKind);
  }
}

/** In development, `?preview=fresh` or `?preview=established` opens a ready-made world instead. */
async function startSession(): Promise<GameSession> {
  if (import.meta.env.DEV) {
    const previewName = new URLSearchParams(window.location.search).get('preview');
    const previews = await import('./interface/development/previewWorlds');
    if (previews.isPreviewWorldName(previewName)) {
      return previews.createPreviewSession(previewName);
    }
  }
  return startGameSession(readStartOptions());
}

/**
 * The 3D world view drives the session's clock (it calls `advanceFrame` every
 * frame). Without WebGL the game still runs, over a plain sea, so the player
 * is never left with a blank page.
 */
function createWorld(container: HTMLElement, session: GameSession): WorldViewKind {
  try {
    const worldView = createWorldView(container, session, session.interaction);
    const preferences = session.preferences;
    worldView.setQualityPreference(preferences.quality);
    preferences.qualityChanged.add(() => worldView.setQualityPreference(preferences.quality));
    return 'real';
  } catch (problem) {
    console.warn('The 3D world could not start; showing a plain sea instead.', problem);
    container.replaceChildren();
    createStandInWorldView(container, session);
    return 'standIn';
  }
}

/** Forgets this world and reloads without a seed in the address, so a fresh random world is drawn. */
function startNewGame(session: GameSession): void {
  session.abandonWithoutSaving();
  const address = new URL(window.location.href);
  address.searchParams.delete('seed');
  address.searchParams.delete('preview');
  window.location.replace(address.toString());
}

async function installDevelopmentHooks(gameInterface: GameInterface, worldViewKind: WorldViewKind): Promise<void> {
  const hooks = await import('./interface/development/developmentHooks');
  hooks.installDevelopmentHooks(gameInterface, worldViewKind);
}

function requireElement(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (found === null) {
    throw new Error(`index.html has no element with id "${id}"`);
  }
  return found;
}

void boot();
