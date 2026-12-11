// Development only: `?scenario=showcase` opens the 3D developer's showcase
// world (one of everything, animated without the simulation's systems)
// under the real interface, so every panel can be seen over a full world.
// Commands still run through a real Simulation, so building works.

import { gameData } from '../../game-data';
import { ShowcaseDriver } from '../../presentation/preview/ShowcaseDriver';
import { createShowcase } from '../../presentation/preview/showcaseState';
import { GameSession } from '../../session';

/** The seed world-preview.html opens the showcase with, so both pages show the same world. */
const showcaseDefaultSeed = 7;

/** Never autosaved: the showcase is hand-made, not a game to continue. */
export function createShowcaseSession(requestedSeed: number | null): GameSession {
  const driver = new ShowcaseDriver(createShowcase(requestedSeed ?? showcaseDefaultSeed, gameData), gameData);
  return new GameSession(driver, false);
}
