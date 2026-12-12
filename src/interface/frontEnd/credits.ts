// Who made the game, in one place: every screen that credits anyone (the
// main menu's foot, the settings' Credits) reads from here, and
// docs/ART_GUIDE.md's Credits section records the same. Only the people
// and the studio are credited; no tools or engines.

import { gameName } from '../text/gameName';
import { menuThemeTitle } from './music/menuTheme';

export const studioName = 'Desert Stardust Studios';
export const creators: readonly string[] = ['Greg Carrasco', 'Lucas Lucero'];

const creatorNames = creators.join(' and ');

/** "Loopwright Isles — a Desert Stardust Studios game by Greg Carrasco and Lucas Lucero". */
export const gameCredit = `${gameName} — a ${studioName} game by ${creatorNames}`;

/** "“Gilded Switchyard” — music by Greg Carrasco and Lucas Lucero, Desert Stardust Studios". */
export const musicCredit = `“${menuThemeTitle}” — music by ${creatorNames}, ${studioName}`;
