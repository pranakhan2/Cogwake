// The rhythm each busy thing plays: which strokes, how loud, and the pause
// after each. Work rhythms cycle through their steps with a little random
// give in every gap, so two lumber camps never saw in step and no pattern
// repeats exactly. Trains are different: their chuffs follow their speed
// (see trainRhythm).

import type { ActivityKind } from '../listening/worldActivity';
import type { SoundName } from '../soundCatalogue';

export interface RhythmStep {
  readonly sound: SoundName;
  /** Loudness of this stroke relative to the others, 0 to 1. */
  readonly level: number;
  /** The heavier variant (a push stroke, a heavier pick). */
  readonly heavy: boolean;
  /** Seconds until the next stroke. */
  readonly gapSeconds: number;
}

/** Each gap may stretch or shrink by up to this share, so rhythms breathe like people working. */
export const gapVariation = 0.18;

function step(sound: SoundName, level: number, gapSeconds: number, heavy = false): RhythmStep {
  return { sound, level, heavy, gapSeconds };
}

/** Work rhythms, by what is working. Kinds absent here (the train, the smelter) sound another way. */
export const workRhythms: Partial<Record<ActivityKind, readonly RhythmStep[]>> = {
  lumberCamp: [
    step('sawStroke', 0.8, 0.5, true),
    step('sawStroke', 0.7, 0.5),
    step('sawStroke', 0.8, 0.5, true),
    step('sawStroke', 0.7, 1.8),
    step('axeChop', 0.7, 0.95),
    step('axeChop', 0.7, 0.95),
    step('axeChop', 0.75, 2.6),
  ],
  quarry: [step('pickStrike', 0.7, 1.15), step('pickStrike', 0.65, 1.3), step('chiselTap', 0.6, 0.75), step('chiselTap', 0.55, 2.2)],
  ironMine: [step('pickStrike', 0.6, 1.25, true), step('pickStrike', 0.55, 1.5, true), step('mineCartRoll', 0.7, 3.8)],
  farm: [step('scytheSwish', 0.7, 1.4), step('scytheSwish', 0.65, 1.6), step('scytheSwish', 0.7, 3)],
  fishery: [step('winchRatchet', 0.55, 2.6), step('netSplash', 0.7, 3.4), step('winchRatchet', 0.5, 4.2)],
  // Deeper down than the iron mine: the winding engine heaves, then coal rattles down the screen.
  coalMine: [step('windingEngine', 0.65, 3.1), step('coalTumble', 0.6, 2.4), step('pickStrike', 0.4, 1.4, true), step('pickStrike', 0.4, 2.6)],
  // Air blown through the melt, then the steam hammer on the hot billet, blows falling lighter.
  steelworks: [step('converterBlow', 0.6, 3.4), step('steamHammer', 0.6, 1.2, true), step('steamHammer', 0.5, 1.2), step('steamHammer', 0.4, 3.6)],
  // Unhurried and wet: the wheel goes round, then somebody pats the blocks into shape.
  clayPit: [step('bucketWheel', 0.6, 3), step('claySlap', 0.6, 0.9), step('claySlap', 0.5, 0.8), step('claySlap', 0.55, 3.2)],
  // The beam engine sets the pace, stately and slow; the picks ring brighter than on iron.
  copperMine: [step('beamEngine', 0.6, 3.2), step('copperRing', 0.55, 1.3, true), step('copperRing', 0.5, 2.8)],
  // Hardly a mine at all to listen to: the wheel clicks round, and then something sings.
  crystalMine: [step('basketWheel', 0.45, 3.4), step('crystalTap', 0.5, 2.1), step('crystalTap', 0.42, 4.2)],
  // A long slow draught, then a stack counted out: nobody hurries a kiln.
  brickworks: [step('kilnRoar', 0.55, 3.4), step('brickClink', 0.5, 1.6), step('brickClink', 0.45, 3.8)],
  // Poured, left to think about it, then tapped until it rings true.
  brassworks: [step('brassPour', 0.55, 3.2), step('brassTap', 0.5, 1.9), step('brassTap', 0.4, 3.4)],
  // Mostly it just ticks; now and then it strikes the quarter.
  clockTower: [step('clockTick', 0.3, 7), step('clockTick', 0.3, 7), step('clockTick', 0.3, 7), step('clockChime', 0.45, 12)],
  construction: [
    step('hammerStrike', 0.7, 0.38),
    step('hammerStrike', 0.7, 0.38),
    step('hammerStrike', 0.75, 1.3),
    step('sawStroke', 0.55, 0.5, true),
    step('sawStroke', 0.5, 1.6),
  ],
  cart: [step('cartCreak', 0.55, 1.9), step('cartCreak', 0.45, 2.6)],
  ship: [step('shipCreak', 0.6, 4.5), step('shipCreak', 0.5, 6)],
  // Four soft beats, and now and then a sigh as the envelope is trimmed.
  airship: [step('propellerBeat', 0.4, 1.9), step('propellerBeat', 0.36, 1.9), step('propellerBeat', 0.4, 1.9), step('gasValve', 0.3, 5)],
};

/** How many of each kind may be heard at once: the nearest few, so a busy island stays clear. */
export const loudestSourcesHeard: Readonly<Record<ActivityKind, number>> = {
  train: 2,
  cart: 2,
  lumberCamp: 2,
  quarry: 2,
  ironMine: 2,
  smelter: 1,
  farm: 2,
  fishery: 2,
  coalMine: 2,
  steelworks: 1,
  clayPit: 2,
  copperMine: 2,
  crystalMine: 2,
  brickworks: 1,
  brassworks: 1,
  clockTower: 1,
  construction: 3,
  ship: 1,
  airship: 1,
};

/** Train chuffs: about one a tile, as a small engine's four strokes a wheel turn would sound at this scale. */
const chuffsPerTile = 1;
/** However fast the train (and the game), chuffs never come quicker than this: beyond it they would buzz. */
const mostChuffsPerSecond = 7;
/** A crawling train still chuffs now and then rather than falling silent. */
const fewestChuffsPerSecond = 0.8;
/** One "ta-tum" of the wheels every this many tiles. */
const tilesPerRailJoint = 2;

/** Seconds between chuffs for a train running at this many tiles per real second. */
export function secondsBetweenChuffs(tilesPerSecond: number): number {
  const chuffsPerSecond = Math.min(mostChuffsPerSecond, Math.max(fewestChuffsPerSecond, tilesPerSecond * chuffsPerTile));
  return 1 / chuffsPerSecond;
}

/** Seconds between rail joints for a train running at this many tiles per real second; null when too slow to clatter. */
export function secondsBetweenRailJoints(tilesPerSecond: number): number | null {
  return tilesPerSecond < 0.3 ? null : tilesPerRailJoint / tilesPerSecond;
}
