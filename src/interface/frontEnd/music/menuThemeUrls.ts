// Where the menu theme is, in each format supplied: public/audio/menu-theme.m4a,
// .mp3 or .ogg (vite.config.ts lists the ones present). Relative to the page,
// so the game also runs from a file inside the app shells.

export function menuThemeUrls(): readonly string[] {
  const fileNames = typeof __MENU_THEME_FILES__ === 'undefined' ? [] : __MENU_THEME_FILES__;
  return fileNames.map((fileName) => `${import.meta.env.BASE_URL}audio/${fileName}`);
}
