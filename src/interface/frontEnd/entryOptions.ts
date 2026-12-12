// How the page was asked to open, read from its address, and the addresses
// the game uses to come back to the title screens:
//   ?skipSplash=1        no studio splash (development, tests, screenshots)
//   ?debug=1             the debug mode, which also skips the splash
//   ?seed=1234           after the splash, straight into that world (see startGame)
//   ?menu=newGame        after the splash, the new-game screen (the in-game "New game")
//   ?preview=…, ?scenario=…  development builds only: a ready-made world, no title screens

export type ScreenAfterSplash = 'mainMenu' | 'newGame' | 'worldFromAddress';

export interface EntryOptions {
  readonly skipsSplash: boolean;
  readonly screenAfterSplash: ScreenAfterSplash;
  /** A development preview or scenario, which opens without the title screens. */
  readonly opensDevelopmentWorld: boolean;
}

const switchedOn = (value: string | null): boolean => value !== null && value !== '0' && value !== 'false';

export function readEntryOptions(address: Location = window.location, isDevelopmentBuild = import.meta.env.DEV): EntryOptions {
  const parameters = new URLSearchParams(address.search);
  const hasSeed = (parameters.get('seed') ?? '').trim() !== '';
  return {
    // The same rule as the script in index.html that hides the splash before the first paint.
    skipsSplash:
      switchedOn(parameters.get('skipSplash')) || switchedOn(parameters.get('debug')) || parameters.has('preview') || parameters.has('scenario'),
    screenAfterSplash: hasSeed ? 'worldFromAddress' : parameters.get('menu') === 'newGame' ? 'newGame' : 'mainMenu',
    opensDevelopmentWorld: isDevelopmentBuild && (parameters.has('preview') || parameters.has('scenario')),
  };
}

/**
 * The address of the title screens, without the splash (the player has seen
 * it) and without any world: the in-game "Main menu" and "New game" go here.
 */
export function titleScreenAddress(screen: 'mainMenu' | 'newGame'): string {
  const address = new URL(window.location.href);
  for (const worldParameter of ['seed', 'preview', 'scenario', 'menu']) {
    address.searchParams.delete(worldParameter);
  }
  address.searchParams.set('skipSplash', '1');
  if (screen === 'newGame') {
    address.searchParams.set('menu', 'newGame');
  }
  return address.toString();
}
