// Boots the game in the browser. index.html already shows the studio splash
// before this runs; this small entry starts the menu music (it plays from
// the first touch, if not at once), then loads the title screens and the
// game together in the background while the splash shows its minimum time.
// The title screens (src/interface/frontEnd) take it from there and hand
// over to launchGame.ts once the player has chosen a game.
//
// Development addresses that open a ready-made world (`?preview=`,
// `?scenario=`) skip the title screens and go straight into it.

import { readEntryOptions } from './interface/frontEnd/entryOptions';
import { MenuMusic } from './interface/frontEnd/music/MenuMusic';
import { StudioSplash } from './interface/frontEnd/StudioSplash';
import { gameName } from './interface/text/gameName';
import { Preferences } from './session/preferences';

async function boot(): Promise<void> {
  // index.html carries the name too, for the moment before this runs; this keeps the tab in step with the one constant.
  document.title = gameName;
  const entry = readEntryOptions();
  const splash = StudioSplash.fromPage();
  if (entry.opensDevelopmentWorld) {
    void splash?.leave();
    const game = await import('./launchGame');
    await game.launchDevelopmentWorld();
    return;
  }
  const preferences = new Preferences();
  const music = new MenuMusic(preferences);
  music.start(splash?.whenLogoLoaded() ?? Promise.resolve());
  if (import.meta.env.DEV) {
    window.cogwakeMenuMusic = music;
  }
  const [titleScreens, game] = await Promise.all([import('./interface/frontEnd/FrontEnd'), import('./launchGame')]);
  titleScreens.runTitleScreens({ entry, splash, preferences, music, startGame: game.launchChosenGame });
}

declare global {
  interface Window {
    /** Development only: the title music, so the browser checks can hear whether it plays. */
    cogwakeMenuMusic?: MenuMusic;
  }
}

void boot();
