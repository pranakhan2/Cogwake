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
    description: (required) => `Draw some track and put ${required} stations on it. Every great railway starts with a short stretch.`,
  },
  ironHorse: {
    title: 'The iron horse',
    description: (required) => `Close your line into a loop: the company sends your first train free. Then let it deliver ${required} loads round the loop; goods and passengers both count.`,
  },
  roadInland: {
    title: 'A road inland',
    description: (required) => `Bring in ${required} goods from a building only a road puts within the carts' reach.`,
  },
  closeTheLoop: {
    title: 'Close the loop',
    description: (required) => `Join the line back onto itself, then let trains deliver ${required} loads round the loop.`,
  },
  reachFarther: {
    title: 'Reach farther',
    description: (required) => `Lay ${required} tiles of branch or bridge: a spur up a valley, or a hop over the water.`,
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
