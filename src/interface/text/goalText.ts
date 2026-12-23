// The goal card and milestone celebrations: each milestone's title and
// one-line description in the guide's voice, and the card's own
// labels. Counts come from game data and are passed in, so the words never
// disagree with the rules.

import type { MilestoneId } from '../../game-data';
import type { ChapterStanding } from '../../simulation';

export interface MilestoneWords {
  readonly title: string;
  /** One short line; `required` is the amount the condition asks for. */
  readonly description: (required: number) => string;
}

export const milestoneWords: Readonly<Record<MilestoneId, MilestoneWords>> = {
  firstLine: {
    title: 'A first line',
    description: (required) => `Draw a line of track out past the depot and back round to where it began, so it wakes as a loop, and put ${required} stations on it. Every great railway starts with one loop.`,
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
  castANet: {
    title: 'Cast a net',
    description: (required) => `See ${required} plates of fish eaten. The sea has been full of supper all this time, and too polite to mention it.`,
  },
  blackIsle: {
    title: 'The black isle',
    description: () => 'There is a dark smudge south of here that no chart will own to. Put a harbour on it and see what comes off on your gloves.',
  },
  coalHome: {
    title: 'Coal comes home',
    description: (required) => `Fill a corner of the home stores with ${required} coal. The miners will want a roof, a meal and a ship that remembers them.`,
  },
  firstSteel: {
    title: 'First steel',
    description: (required) => `Put ${required} steel in the home stores. Iron and coal get on famously, given a roof and a great deal of heat.`,
  },
  reedShoals: {
    title: 'The reed shoals',
    description: () => 'South-west of home the sea gets shallow and the chart gets vague. Put a harbour on the shoals before the herons object.',
  },
  clayHome: {
    title: 'Clay comes home',
    description: (required) => `Put ${required} clay in the home stores. It is only mud with prospects, but I have a feeling about it.`,
  },
  firstBricks: {
    title: 'First bricks',
    description: (required) => `Put ${required} bricks in the home stores. Take one lump of mud, add coal, and wait until it is a building.`,
  },
  brickStreet: {
    title: 'A street of townhouses',
    description: (required) => `See ${required} townhouses stand on the home island. Tap a cottage to rebuild it where it is; the residents need not so much as put their hats on.`,
  },
  greenIsle: {
    title: 'The green isle',
    description: () => 'Far to the south-east there is an island the colour of an old church roof. Nobody has painted it. Put a harbour there and find out who is responsible.',
  },
  copperHome: {
    title: 'Copper comes home',
    description: (required) => `Put ${required} copper in the home stores. It is the long way round, so pack the ship a lunch.`,
  },
  firstBrass: {
    title: 'First brass',
    description: (required) => `Put ${required} brass in the home stores. Copper goes in, coal goes under, and out comes everything I have ever wanted.`,
  },
  townClock: {
    title: 'The town clock',
    description: () => 'Raise a clock tower on the home island. Those who live within hearing work a little quicker, having run out of excuses.',
  },
  raiseTheDock: {
    title: 'Raise the airship dock',
    description: () => 'There is an island to the south that no ship can land on, being mostly cliff. So we shall go over the top. Raise an airship dock at home, to begin with.',
  },
  firstFlight: {
    title: 'First flight',
    description: (required) => `Raise a dock on the sky island, build an airship to fly there, and set down ${required} goods. Nobody has ever delivered anything to it before. It must be very behind.`,
  },
  crystalHome: {
    title: 'The crystal comes home',
    description: (required) => `Put ${required} aether crystal in the home stores. It hums, it glows, and it is found nowhere else. I have written down several theories.`,
  },
};

/** The screen that closes a chapter. */
export interface ChapterEnding {
  readonly title: string;
  readonly body: string;
}

/** By the goal that ended the chapter. */
const chapterEndings: Partial<Record<MilestoneId, ChapterEnding>> = {
  firstPour: {
    title: 'The first pour',
    body: 'Molten iron, made on your own islands. I have checked the figures twice, and the company is very proud of you. That is the end of chapter one. Put the kettle on; the sea has more to say.',
  },
  firstSteel: {
    title: 'First steel',
    body: 'Hold it up to the light: that is the black isle and the iron island, shaking hands. Tap a train and we can give it a steel locomotive, which pulls eight wagons and does not sulk on hills. So ends chapter two. There is a damp patch on my chart, off to the south-west, and I did not spill anything.',
  },
  brickStreet: {
    title: 'A street of townhouses',
    body: 'Look at it: brick fronts, brass knockers, and somebody has already put out a geranium. That was a mudbank once, and we carried it home by the shipload. So ends chapter three. And the bigger chart I ordered has arrived. There is something green on it, far to the south-east, and it is not a forest.',
  },
  townClock: {
    title: 'The town clock',
    body: 'There. It is exactly now, and for once everybody knows it. So ends chapter four. I kept back a little of the brass: valves, a wheel, a very small bell. They are fittings, and they are not for a ship that floats on water. There is one more island on my chart, away to the south, and it is not at sea level.',
  },
  crystalHome: {
    title: 'The crystal comes home',
    body: 'Turn the lamp down a moment. There: it goes on shining by itself. We went over the clouds for that, in a brass birdcage, and we were back for supper. So ends chapter five. I asked the aether what it is for, and it says lamps: tap the town clock and we can fit one, to shine at all hours. The airship has been making eyes at a crystal too. I think she would go quicker for it. The islands are yours, and so is the sky.',
  },
};

/** Where a chart from before the newer islands were found runs out: a new game has farther to go. */
const olderChartEndings: Partial<Record<MilestoneId, ChapterEnding>> = {
  castANet: {
    title: 'A full table',
    body: 'Fish and grain on every plate, and iron in the stores. This older chart of yours ends here: a new island comes with a wider sea and a dark smudge to the south.',
  },
  firstSteel: {
    title: 'First steel',
    body: 'Hold it up to the light: that is the black isle and the iron island, shaking hands. Tap a train and we can give it a steel locomotive, which pulls eight wagons and does not sulk on hills. This older chart of yours ends here, with everything on it still yours: a new island comes with reedy shoals to the south-west.',
  },
  brickStreet: {
    title: 'A street of townhouses',
    body: 'Look at it: brick fronts, brass knockers, and somebody has already put out a geranium. That was a mudbank once, and we carried it home by the shipload. This older chart of yours ends here, quite full, and the islands on it are yours to build as you please.',
  },
  townClock: {
    title: 'The town clock',
    body: 'There. It is exactly now, and for once everybody knows it. So ends chapter four. I kept back a little of the brass: valves, a wheel, a very small bell. They are fittings, and they are not for a ship that floats on water. You will find an airship dock in the Sea tray: raise two, and see what the air is good for. This chart of yours has no more islands on it, but a new game has one that no ship can reach. The islands are yours, and so is the time.',
  },
};

/** `isLastGoal`: this world's story has no goal after it. */
export function chapterEndingFor(milestoneId: MilestoneId, isLastGoal: boolean): ChapterEnding {
  const olderChartEnding = isLastGoal ? olderChartEndings[milestoneId] : undefined;
  return olderChartEnding ?? chapterEndings[milestoneId] ?? { title: milestoneWords[milestoneId].title, body: milestoneText.nothingUnlocked };
}

export const milestoneText = {
  step: ({ chapter, goalNumber, goalsInChapter }: ChapterStanding) => `Chapter ${chapter} · Goal ${goalNumber} of ${goalsInChapter}`,
  progress: (achieved: number, required: number) => `${achieved} / ${required}`,
  unlocks: 'Unlocks',
  unlocksNothing: 'Bragging rights',
  completedHeading: 'Goal reached',
  unlocked: (names: string) => `New in the build menu: ${names}`,
  nothingUnlocked: 'Splendid work. On to the next one.',
  finaleKeepPlaying: 'Keep building',
  allComplete: 'Every goal reached',
  allCompleteDescription: 'The islands are yours. Build as you please.',
  /** Said on a locked build card: which goal opens it, with its chapter once that is not the one being played. */
  unlockedBy: (goalNumber: number, title: string, laterChapter: number | null) =>
    laterChapter === null ? `Unlocks with goal ${goalNumber}: ${title}` : `Unlocks in chapter ${laterChapter}: ${title}`,
} as const;
