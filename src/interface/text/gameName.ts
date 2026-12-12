// The game's name, in one place: the wordmark, the page title, the menus and
// the credits all read it from here, so it can change again cheaply.
// (Storage keys, the package name and other internal identifiers keep the
// working title "cogwake", so existing saves and settings still load.)

/** The large word of the wordmark. */
export const gameNameLead = 'Loopwright';
/** The smaller word set beneath it. */
export const gameNameTail = 'Isles';

export const gameName = `${gameNameLead} ${gameNameTail}`;
