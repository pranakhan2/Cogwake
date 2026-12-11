// Reads how the page was asked to start from its address:
//   ?seed=1234           start (or continue) the world generated from seed 1234
//   ?scenario=showcase   development builds only: open the 3D showcase world
//                        under the interface instead of a real game (see main.ts)

export type StartScenario = 'game' | 'showcase';

export interface StartOptions {
  readonly scenario: StartScenario;
  /** Null when the address names no seed: continue the autosave, or pick one at random. */
  readonly requestedSeed: number | null;
}

export function readStartOptions(address: Location = window.location): StartOptions {
  const parameters = new URLSearchParams(address.search);
  return {
    scenario: parameters.get('scenario') === 'showcase' ? 'showcase' : 'game',
    requestedSeed: parseSeed(parameters.get('seed')),
  };
}

function parseSeed(text: string | null): number | null {
  if (text === null || text.trim() === '') {
    return null;
  }
  const seed = Number(text);
  return Number.isSafeInteger(seed) ? seed : null;
}

/** Seeds are 32-bit unsigned whole numbers, like the world generator's own random state. */
export function pickRandomSeed(): number {
  const largestSeedExclusive = 2 ** 32;
  return Math.floor(Math.random() * largestSeedExclusive);
}
