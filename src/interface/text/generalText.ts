// Labels for the top bar, menus, milestone messages, mode hints and the
// first-run hints.

import type { BuildingKind } from '../../game-data';
import type { QualityPreference } from '../../session';

export const topBarText = {
  workersLabel: 'Workers housed, and how many of them have a job',
  employedSuffix: ' at work',
  pause: 'Pause',
  resume: 'Resume',
  speed: (multiplier: number) => `${multiplier}×`,
  speedLabel: (multiplier: number) => `Run at ${multiplier}× speed`,
  menu: 'Menu',
  storageOf: (islandName: string) => `Stores on ${islandName}`,
} as const;

export const menuText = {
  title: 'Cogwake',
  resume: 'Back to the game',
  newGame: 'New game',
  quality: 'Graphics',
  about: 'About',
  newGameTitle: 'Start a new game?',
  newGameBody: 'Your current island and everything on it will be lost. A new world is drawn from a fresh seed.',
  newGameConfirm: 'Start afresh',
  newGameCancel: 'Keep playing',
  aboutTitle: 'About Cogwake',
  aboutBody:
    'A small railway company in a brass-and-steam ocean world. Gather goods, house and feed your workers, and lay trains and sea routes to carry everything where it is needed. There is no money and no timer: a mistake only slows you down.',
  aboutSeed: (seed: number) => `World seed ${seed}`,
  close: 'Close',
} as const;

export const qualityNames: Readonly<Record<QualityPreference, string>> = {
  automatic: 'Auto',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const milestoneText = {
  heading: 'Milestone',
  step: (number: number, total: number) => `Milestone ${number} of ${total}`,
  progress: (achieved: number, required: number) => `${achieved} / ${required}`,
  completedHeading: 'Milestone reached',
  unlocked: (names: string) => `Unlocked: ${names}`,
  nothingUnlocked: 'The way ahead is open.',
  finaleTitle: 'The first pour!',
  finaleBody:
    'Iron flows on your islands. Your little railway company has grown into something to be proud of. Rumour has it the skies are next…',
  finaleKeepPlaying: 'Keep building',
  allComplete: 'All milestones reached',
  allCompleteDescription: 'Keep building. The skies are next…',
} as const;

export const buildMenuText = {
  open: 'Build',
  title: 'Build',
  close: 'Close',
  free: 'Free',
  missing: (list: string) => `Needs ${list} more`,
  lockedCount: (count: number) => (count === 1 ? '1 more to unlock' : `${count} more to unlock`),
  startHere: 'Start here',
} as const;

export const modeHintText = {
  placing: (buildingName: string) => `Placing a ${buildingName.toLowerCase()}`,
  layingTrack: 'Laying track',
  layingTrackHint: 'Tap another station on this island to run a line to it. Track goes around buildings, never over them.',
  chartingSeaRoute: 'Charting a sea route',
  chartingSeaRouteHint: 'Tap a harbour on another island to send a ship there.',
  cancel: 'Cancel',
} as const;

export const successText = {
  built: (buildingName: string) => `${buildingName} built`,
  trainLineLaid: 'Track laid. A train is on its way.',
  seaRouteOpened: 'Sea route opened. Now choose what the ship carries, or it sails empty.',
  demolished: 'Demolished. Its materials went back into store.',
  trainLineRemoved: 'Train line removed.',
  seaRouteRemoved: 'Sea route removed.',
} as const;

/** One hint per step of the first-run sequence; each is dismissed with its button. */
export interface FirstRunHint {
  readonly title: string;
  readonly body: string;
  readonly button: string;
  /** Which part of the interface the hint points at. */
  readonly pointsAt: 'milestone' | 'buildButton' | 'storage';
}

export const firstRunHints: readonly FirstRunHint[] = [
  {
    title: 'Welcome to Cogwake',
    body: 'Your current goal is always shown here, with how far along you are.',
    button: 'Next',
    pointsAt: 'milestone',
  },
  {
    title: 'Everything is paid in goods',
    body: 'These are the island’s stores. New buildings are paid from them.',
    button: 'Next',
    pointsAt: 'storage',
  },
  {
    title: 'Start with timber',
    body: 'Open Build and place a lumber camp beside the forest, close enough to the depot that it collects the wood. A cottage within a short walk gives it workers.',
    button: 'Got it',
    pointsAt: 'buildButton',
  },
];

export const firstRunSkip = 'Skip';

/** The build menu marks this building "Start here" until the first milestone is reached. */
export const recommendedBuilding: BuildingKind = 'lumberCamp';
