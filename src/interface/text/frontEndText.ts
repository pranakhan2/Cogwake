// The title screens: the main menu, the new-game screen with its complexity
// levels, the shared settings screen and the studio splash.

import type { ComplexityLevel } from '../../game-data/complexity';

export const splashText = {
  logoAlt: 'Desert Stardust Studios',
} as const;

export const mainMenuText = {
  tagline: 'A railway company in a world of brass, steam and sea',
  continue: 'Continue',
  newGame: 'New game',
  settings: 'Settings',
  credit: 'A Desert Stardust Studios game',
  /** The line under Continue: where the player left off. */
  savedGameLine: (islandName: string, goalLine: string, timeLine: string) => `${islandName} · ${goalLine} · ${timeLine}`,
  goalReached: (completed: number, total: number, title: string) => (completed === total ? 'Every goal reached' : `Goal ${completed + 1} of ${total}: ${title}`),
  timeOnIsland: (minutes: number) => (minutes < 60 ? `${minutes} min on the island` : `${Math.floor(minutes / 60)} h ${minutes % 60} min on the island`),
  replaceSaveTitle: 'Start a new game?',
  replaceSaveBody: 'Your saved island will be left behind once the new one begins. Until then, Continue still takes you back.',
  replaceSaveConfirm: 'Choose a new island',
  replaceSaveCancel: 'Keep my island',
  saveTooOldTitle: 'A fresh start',
  saveTooOldBody:
    'Your saved island comes from before the railways were rebuilt, and the new track will not fit it. The company will find you a brand-new island instead.',
  saveTooOldButton: 'Off we go',
} as const;

export interface ComplexityWords {
  readonly name: string;
  /** Two short lines: how the game feels at this level. */
  readonly description: string;
  /** What changes from the game as designed, one short item each. */
  readonly changes: readonly string[];
}

export const complexityWords: Readonly<Record<ComplexityLevel, ComplexityWords>> = {
  leisurely: {
    name: 'Leisurely',
    description: 'Room to tinker and try things. The land forgives and the goals come quickly.',
    changes: ['More in store at the start', 'Cheaper track and buildings', 'Forests and rock grow back faster', 'Smaller goals'],
  },
  steady: {
    name: 'Steady',
    description: 'The railway as the company planned it. A gentle climb with a few puzzles.',
    changes: ['The game as designed', 'Recommended for a first island'],
  },
  intricate: {
    name: 'Intricate',
    description: 'Every tile of track is a decision. Plan the line before the first spike goes in.',
    changes: ['Leaner stores at the start', 'Dearer track and bridges', 'The land recovers slowly', 'Larger goals'],
  },
};

export const newGameText = {
  title: 'A new island',
  subtitle: 'How intricate should the work be?',
  levelsLabel: 'Complexity',
  seed: (seed: number) => `Island No. ${seed}`,
  anotherIsland: 'Another island',
  start: 'Start',
  back: 'Back',
} as const;

export const settingsText = {
  title: 'Settings',
  sound: 'Sound',
  music: 'Music',
  effects: 'Effects',
  ambience: 'Ambience',
  muteAll: 'Mute all',
  graphics: 'Graphics',
  reduceMotion: 'Reduce motion',
  reduceMotionNote: 'Calmer camera, simple fades.',
  progress: 'Progress',
  resetProgress: 'Reset progress',
  resetProgressTitle: 'Reset your progress?',
  resetProgressBody: 'Your saved island and everything on it will be gone for good. Your settings stay as they are.',
  resetProgressConfirm: 'Reset',
  resetProgressCancel: 'Keep it',
  resetDone: 'Progress reset. A fresh island awaits.',
  back: 'Back',
  close: 'Close',
} as const;

export const inGameFrontEndText = {
  mainMenu: 'Main menu',
  settings: 'Settings',
} as const;
