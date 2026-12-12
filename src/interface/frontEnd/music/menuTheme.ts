// The song of the title screens, in one place: its title (credited in the
// settings and on the main menu) and its file slot. To replace the song,
// drop the new file into public/audio/ under the same name (any of the
// formats below), change the title here, and restart the development server
// or rebuild. vite.config.ts reads the slot from here.

/** No artist is known, so only the title is credited. */
export const menuThemeTitle = 'Gilded Switchyard';

/** The slot, in public/audio/, in order of preference: the browser plays the first it can. */
export const menuThemeFileNames: readonly string[] = ['menu-theme.m4a', 'menu-theme.mp3', 'menu-theme.ogg'];
