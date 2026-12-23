// Words for the land (or sea) a producer works: how much forest, rock, ore,
// soil or fish is left in its reach, whether it will hold at this rate, and what would help.

import type { TerrainKind } from '../../game-data';

/** How the foreman speaks of each ground and the work done on it. */
interface GroundWords {
  /** The inspector section's title. */
  readonly title: string;
  /** "Felling": the work, at the start of a sentence. */
  readonly working: string;
  /** "fell": what there is nothing left to do. */
  readonly verb: string;
  /** "the forest". */
  readonly ground: string;
  /** "grows back". */
  readonly growsBack: string;
  /** "Thick with trees". */
  readonly full: string;
  /** "camps": more producers of the kind. */
  readonly producers: string;
}

const wordsByGround: Partial<Record<TerrainKind, GroundWords>> = {
  forest: { title: 'Forest in reach', working: 'Felling', verb: 'fell', ground: 'the forest', growsBack: 'grows back', full: 'Thick with trees and nobody felling yet.', producers: 'camps' },
  rock: { title: 'Rock in reach', working: 'Quarrying', verb: 'quarry', ground: 'the rock', growsBack: 'weathers back', full: 'Solid rock, not a chisel mark on it yet.', producers: 'quarries' },
  ironOreDeposit: { title: 'Ore in reach', working: 'Mining', verb: 'dig', ground: 'the seam', growsBack: 'seeps back', full: 'A rich seam, untouched so far.', producers: 'mines' },
  coalSeam: { title: 'Coal in reach', working: 'Mining', verb: 'dig', ground: 'the seam', growsBack: 'seeps back', full: 'A thick black seam, untouched so far.', producers: 'mines' },
  clayBed: { title: 'Clay in reach', working: 'Digging', verb: 'dig', ground: 'the clay', growsBack: 'settles back', full: 'Smooth wet clay, and not a footprint in it.', producers: 'pits' },
  copperLode: { title: 'Copper in reach', working: 'Mining', verb: 'dig', ground: 'the lode', growsBack: 'seeps back', full: 'A bright green lode, untouched so far.', producers: 'mines' },
  aetherVein: { title: 'Aether in reach', working: 'Mining', verb: 'dig', ground: 'the vein', growsBack: 'grows back', full: 'A humming vein of crystal, untouched so far.', producers: 'mines' },
  fertileSoil: { title: 'Soil in reach', working: 'Cropping', verb: 'crop', ground: 'the soil', growsBack: 'recovers', full: 'Fields in fine heart, nothing taken yet.', producers: 'farms' },
  ocean: { title: 'Fish in reach', working: 'Netting', verb: 'net', ground: 'the shoal', growsBack: 'gathers again', full: 'The water is silver with fish and not a net in it yet.', producers: 'fisheries' },
};

const fallbackWords: GroundWords = { title: 'Land in reach', working: 'Working', verb: 'work', ground: 'the land', growsBack: 'grows back', full: 'Untouched so far.', producers: 'producers' };

function wordsFor(terrain: TerrainKind): GroundWords {
  return wordsByGround[terrain] ?? fallbackWords;
}

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function minutesWords(minutes: number): string {
  return minutes <= 1 ? 'about a minute' : `about ${minutes} minutes`;
}

export const landStockText = {
  title: (terrain: TerrainKind) => wordsFor(terrain).title,
  barLegend: (percent: number) => `${percent}% of full`,
  noGroundLeft: (terrain: TerrainKind) => `No ${wordsFor(terrain).ground.replace('the ', '')} left to work in reach: everything round here is built over.`,
  standingFull: (terrain: TerrainKind) => wordsFor(terrain).full,
  asFastAsItGrows: (terrain: TerrainKind) => {
    const words = wordsFor(terrain);
    return `${words.working} about as fast as ${words.ground} ${words.growsBack}. This can go on for ever.`;
  },
  settling: (terrain: TerrainKind, percent: number) => {
    const words = wordsFor(terrain);
    return `${words.working} a little faster than ${words.ground} ${words.growsBack}; it should settle about ${percent}% full and hold there.`;
  },
  recovering: (terrain: TerrainKind) => `${capitalised(wordsFor(terrain).ground)} ${wordsFor(terrain).growsBack} faster than it is worked. Recovering nicely.`,
  outrunning: (terrain: TerrainKind, minutes: number) => {
    const words = wordsFor(terrain);
    return `${words.working} faster than ${words.ground} ${words.growsBack}: ${minutesWords(minutes)} left at this rate.`;
  },
  slowing: (percent: number) => `Running thin, so the work goes at ${percent}% speed.`,
  workedDown: (terrain: TerrainKind, percent: number) => {
    const words = wordsFor(terrain);
    return `Worked right down: whatever ${words.ground} ${words.growsBack} is taken at once, so the work crawls at ${percent}% speed.`;
  },
  stopped: (terrain: TerrainKind) => {
    const words = wordsFor(terrain);
    return `Nothing left to ${words.verb} in reach. Work waits until ${words.ground} ${words.growsBack}.`;
  },
  crowded: (terrain: TerrainKind, others: number) => {
    const words = wordsFor(terrain);
    const sharers = others === 1 ? `Another of your ${words.producers} works` : `${others} other ${words.producers} work`;
    return `${sharers} the same patch. Fewer ${words.producers} here, or one on a fresh patch, would let it hold.`;
  },
  outrunningAlone: (terrain: TerrainKind) => `A second patch would share the load, or rest this one now and then so ${wordsFor(terrain).ground} ${wordsFor(terrain).growsBack}.`,
  restIt: (terrain: TerrainKind) => `Left alone for a few minutes ${wordsFor(terrain).ground} ${wordsFor(terrain).growsBack}. Or build on a fresh patch: demolishing refunds everything.`,
  stallExplanation: 'Nothing left to harvest in reach. Work restarts as the land grows back.',
} as const;
