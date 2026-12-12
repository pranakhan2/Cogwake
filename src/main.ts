// Boots the game in the browser: starts the session (the autosave, or a new
// world from `?seed=` or a random seed), creates the world view in the
// full-window container, mounts the interface over it, and installs the
// debug mode's switch (the debug mode itself loads only when switched on).

import { installDebugSwitch } from './debug/debugSwitch';
import { createStandInWorldView } from './interface/development/standInWorldView';
import { mountInterface, type GameInterface } from './interface';
import { createWorldView, type WorldView } from './presentation';
import { readStartOptions, startGameSession, type GameSession } from './session';

interface CreatedWorld {
  readonly kind: 'real' | 'standIn';
  /** Null for the stand-in, which has no camera to move. */
  readonly worldView: WorldView | null;
}

async function boot(): Promise<void> {
  const session = await startSession();
  const world = createWorld(requireElement('world'), session);
  const debugMode = installDebugSwitch({ session, worldView: world.worldView });
  const gameInterface = mountInterface(requireElement('interface'), session, {
    debugMode,
    startNewGame: () => startNewGame(session),
    focusCameraOn: (tile) => world.worldView?.focusOnTile(tile),
    markForAttention: (buildingIds) => world.worldView?.setAttentionMarkers(buildingIds),
    transportTools: world.worldView?.transportTools,
  });
  if (import.meta.env.DEV) {
    await installDevelopmentHooks(gameInterface, world);
  }
}

/**
 * In development, `?preview=fresh` or `?preview=established` opens a
 * ready-made world instead, and `?scenario=showcase` the 3D showcase world.
 * A production build ignores both and starts the game.
 */
async function startSession(): Promise<GameSession> {
  const startOptions = readStartOptions();
  if (import.meta.env.DEV) {
    const previewName = new URLSearchParams(window.location.search).get('preview');
    const previews = await import('./interface/development/previewWorlds');
    if (previews.isPreviewWorldName(previewName)) {
      return previews.createPreviewSession(previewName);
    }
    if (startOptions.scenario === 'showcase') {
      const showcase = await import('./interface/development/showcaseSession');
      return showcase.createShowcaseSession(startOptions.requestedSeed);
    }
  }
  return startGameSession(startOptions);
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

/** Forgets this world and reloads without a seed in the address, so a fresh random world is drawn. */
function startNewGame(session: GameSession): void {
  session.abandonWithoutSaving();
  const address = new URL(window.location.href);
  address.searchParams.delete('seed');
  address.searchParams.delete('preview');
  address.searchParams.delete('scenario');
  window.location.replace(address.toString());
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

void boot();
