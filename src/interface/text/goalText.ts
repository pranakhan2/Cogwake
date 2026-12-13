// The goal card and milestone celebrations: each milestone's title and
// one-line description in the guide's voice, and the card's own
// labels. Counts come from game data and are passed in, so the words never
// disagree with the rules.

import type { MilestoneId } from '../../game-data';

export interface MilestoneWords {
  readonly title: string;
  /** One short line; `required` is the amount the condition asks for. */
  readonly description: (required: number) => string;
}

export const milestoneWords: Readonly<Record<MilestoneId, MilestoneWords>> = {
  firstLine: {
    title: 'A first line',
    description: (required) => `Draw a line of track out past the depot and back round to where it began, so it wakes as a loop, and put ${required} stations on it. Every great railway starts with one circuit.`,
  },
  ironHorse: {
    title: 'The iron horse',
    description: (required) => `The company sends your first train free with the loop. Give it something to carry, and watch it set down ${required} goods, or workers riding to their work.`,
  },
  roadInland: {
    title: 'A road inland',
    description: (required) => `Bring in ${required} goods from a building only a road puts within the carts' reach.`,
  },
  reachFarther: {
    title: 'Reach farther',
    description: (required) => `Lay ${required} tiles of side loop or bridge: a loop out up a valley and back, or a hop over the water.`,
  },
  harbourBuilt: {
    title: 'A harbour',
    description: () => 'Finish a harbour on the home island, on the shore that faces the sea lanes.',
  },
  setSail: {
    title: 'Set sail',
    description: (required) => `Land ${required} goods on the iron island: a harbour on each shore and a ship between them.`,
  },
  foothold: {
    title: 'A foothold',
    description: () => 'Dig the first iron ore on the iron island. Miners need a roof and food shipped over.',
  },
  firstPour: {
    title: 'The first pour',
    description: (required) => `Store ${required} iron on one island. A smelter turns ore and wood into iron.`,
  },
};

export const milestoneText = {
  step: (number: number, total: number) => `Goal ${number} of ${total}`,
  progress: (achieved: number, required: number) => `${achieved} / ${required}`,
  unlocks: 'Unlocks',
  unlocksNothing: 'Bragging rights',
  completedHeading: 'Goal reached',
  unlocked: (names: string) => `New in the build menu: ${names}`,
  nothingUnlocked: 'Splendid work. On to the next one.',
  finaleTitle: 'The first pour',
  finaleBody:
    'Molten iron, made on your own islands. I have checked the figures twice, and the company is very proud of you. Rumour has it the skies are next…',
  finaleKeepPlaying: 'Keep building',
  allComplete: 'Every goal reached',
  allCompleteDescription: 'The islands are yours. Build as you please; the skies can wait.',
  /** Said on a locked build card: which goal opens it. */
  unlockedBy: (goalNumber: number, title: string) => `Unlocks with goal ${goalNumber}: ${title}`,
} as const;
