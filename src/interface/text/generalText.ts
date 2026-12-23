// Labels for the top bar, menus, the build menu, mode hints, success toasts
// and the first-run hints. Milestone and goal-card words live in goalText.

import type { QualityPreference } from '../../session';
import { gameName } from './gameName';

export const topBarText = {
  employedSuffix: ' at work',
  pause: 'Pause',
  resume: 'Resume',
  speed: (multiplier: number) => `${multiplier}×`,
  speedLabel: (multiplier: number) => `Run at ${multiplier}× speed`,
  menu: 'Menu',
  storageOf: (islandName: string) => `Stores on ${islandName}`,
} as const;

export const menuText = {
  title: gameName,
  resume: 'Back to the game',
  newGame: 'New game',
  about: 'About',
  newGameTitle: 'Start a new game?',
  newGameBody: 'Your islands and everything on them will be left behind. A fresh world is drawn up from a new seed.',
  newGameConfirm: 'Start afresh',
  newGameCancel: 'Keep playing',
  aboutTitle: `About ${gameName}`,
  aboutBody:
    'A small railway company in a world of brass, steam and sea. Gather goods, house and feed your workers, and run trains and ships to carry it all where it is needed. No money, no timer: a mistake only slows you down, and demolishing refunds everything.',
  aboutSeed: (seed: number) => `World seed ${seed}`,
  close: 'Close',
  debugModeOn: 'Switch debug mode on',
  debugModeOff: 'Switch debug mode off',
} as const;

export const qualityNames: Readonly<Record<QualityPreference, string>> = {
  automatic: 'Auto',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const buildMenuText = {
  title: 'Build',
  close: 'Close',
  free: 'Free',
  missing: (list: string) => `Needs ${list} more`,
  nextStep: 'Next step',
  locked: 'Locked',
} as const;

export const modeHintText = {
  placing: (buildingName: string) => `Placing ${buildingName.toLowerCase()}`,
  chartingSeaRoute: 'Charting a sea route',
  chartingSeaRouteHint: 'Tap a harbour on another island and a ship will set off.',
  cancel: 'Cancel',
} as const;

export const successText = {
  built: (buildingName: string) => `${buildingName} staked out. The crew is on its way.`,
  rebuilding: 'The bricklayers have arrived, and have been offered tea. Nobody need move out.',
  demolished: 'Down it comes. Every scrap went back into store.',
  trackStaked: 'Track staked out. The builders lay it from the end nearest the railway.',
  roadStaked: 'Road staked out. Shovels at the ready.',
  stationStaked: 'Station staked out. The platform goes up shortly.',
  trackRemoved: 'Track taken up. All of it went back into store.',
  roadRemoved: 'Road taken up. All of it went back into store.',
  stationRemoved: 'Station taken down. All it cost and its goods went back into store.',
  trainBought: 'A new train, fresh from the sheds. It finds its own way round.',
  steelLocomotiveFitted: 'A steel locomotive, and the paint is barely dry. Give it some more wagons to pull.',
  trainRemoved: 'Train sent to the sheds. All it cost and its cargo went back into store.',
  worksCancelled: 'Works stopped. What was not built yet is refunded in full.',
  seaRouteOpened: 'Sea route open. Tell the ship what to carry, or it sails with an empty hold.',
  seaRouteRemoved: 'Route closed. The ship is off to a well-earned rest.',
} as const;

/** One hint per step of the first-run sequence; each is dismissed with its button. */
export interface FirstRunHint {
  readonly title: string;
  readonly body: string;
  readonly button: string;
  /** Which part of the interface the hint points at. */
  readonly pointsAt: 'milestone' | 'buildButton' | 'storage' | 'workers';
}

export const firstRunHints: readonly FirstRunHint[] = [
  {
    title: 'My card',
    body: 'This is where I keep the goal and the next step. Tap the step and I shall take you there.',
    button: 'Next',
    pointsAt: 'milestone',
  },
  {
    title: 'We pay in goods',
    body: 'These are the island’s stores. Every new building is paid for from them, and knocking one down refunds it all.',
    button: 'Next',
    pointsAt: 'storage',
  },
  {
    title: 'Hands to raise it',
    body: 'New buildings start as scaffolding, and anyone without a job lends a hand. Settlers come to spare beds with food and work nearby. Tap here to see who is doing what.',
    button: 'Next',
    pointsAt: 'workers',
  },
  {
    title: 'Off you go',
    body: 'Buildings, track, stations, roads and trains, all in here. Locked ones say which goal opens them. I shall be in the corner.',
    button: 'Let’s build',
    pointsAt: 'buildButton',
  },
];

export const firstRunSkip = 'Skip';

/** Said once when the game could not carry on from the saved game. */
export const freshStartText = {
  saveTooOldToConvertTitle: 'A fresh start',
  saveTooOldToConvertBody:
    'Your saved island comes from before the railways were rebuilt, and the new track will not fit it. The company has found you a brand-new island instead.',
  understood: 'Off we go',
} as const;
