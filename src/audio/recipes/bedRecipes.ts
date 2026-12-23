// Continuous sounds ("beds") that run as long as something is there to make
// them: the sea washing on the shore, wind in the trees, the smelter's
// furnace, water round a ship's hull. Each is filtered noise swayed by two or
// three slow oscillators at unrelated rates, so the swell never repeats in a
// way the ear can catch. The caller fades a bed in and out; a bed itself
// plays at a steady level until stopped.

import type { NoiseColour } from '../synthesis/noiseBank';
import { filterNode, gainNode } from '../synthesis/soundParts';
import { varied, type SoundCanvas } from '../synthesis/soundRecipe';

/** How far a sway's rate may stray from its nominal rate, as a share of it. */
const swayRateSpread = 0.15;

export type BedName = 'seaWash' | 'windInTrees' | 'furnaceRoar' | 'shipWater' | 'airshipHum' | 'cartRumble' | 'trainRolling';

export interface PlayingBed {
  /** Stops every source of the bed at `time` (the caller has faded it out by then). */
  stop(time: number): void;
}

/** Starts the bed at `canvas.startTime`; it plays into `canvas.output` until stopped. */
export type BedRecipe = (canvas: SoundCanvas) => PlayingBed;

interface Sway {
  /** What the slow oscillator moves: the loudness, or the filter's frequency. */
  readonly target: 'loudness' | 'brightness';
  readonly hertz: number;
  /** For loudness, a share of the level; for brightness, in hertz. */
  readonly depth: number;
}

interface NoiseBedShape {
  readonly colour: NoiseColour;
  readonly filterType: BiquadFilterType;
  readonly frequency: number;
  readonly quality: number;
  readonly level: number;
  readonly sways: readonly Sway[];
}

function noiseBed(shape: NoiseBedShape): BedRecipe {
  return (canvas) => {
    const start = canvas.startTime;
    const source = canvas.noise.source(shape.colour, start, null, canvas.random);
    const filter = filterNode(canvas, shape.filterType, shape.frequency, shape.quality);
    const loudness = gainNode(canvas, shape.level);
    source.connect(filter);
    filter.connect(loudness);
    loudness.connect(canvas.output);
    const oscillators = shape.sways.map((sway) => {
      const slow = canvas.context.createOscillator();
      // A slightly different rate each time, so two beds of the same kind never swell together.
      slow.frequency.value = varied(canvas, sway.hertz, sway.hertz * swayRateSpread);
      slow.start(start);
      const depth = gainNode(canvas, sway.target === 'loudness' ? sway.depth * shape.level : sway.depth);
      slow.connect(depth);
      depth.connect(sway.target === 'loudness' ? loudness.gain : filter.frequency);
      return slow;
    });
    return {
      stop: (time) => {
        source.stop(time);
        oscillators.forEach((slow) => slow.stop(time));
      },
    };
  };
}

/** Waves on a shore: deep pink noise whose brightness and loudness rise and fall like breaking surf. */
const seaWash = noiseBed({
  colour: 'pink',
  filterType: 'lowpass',
  frequency: 700,
  quality: 0.5,
  level: 0.5,
  sways: [
    { target: 'loudness', hertz: 0.083, depth: 0.45 },
    { target: 'loudness', hertz: 0.131, depth: 0.25 },
    { target: 'brightness', hertz: 0.083, depth: 380 },
    { target: 'brightness', hertz: 0.197, depth: 120 },
  ],
});

/** Wind through leaves: a breathy band of noise in slow gusts. */
const windInTrees = noiseBed({
  colour: 'pink',
  filterType: 'bandpass',
  frequency: 1100,
  quality: 0.6,
  level: 0.35,
  sways: [
    { target: 'loudness', hertz: 0.061, depth: 0.5 },
    { target: 'loudness', hertz: 0.173, depth: 0.2 },
    { target: 'brightness', hertz: 0.047, depth: 350 },
  ],
});

/** A furnace roaring: low brown noise with a flicker of flame. */
const furnaceRoar = noiseBed({
  colour: 'brown',
  filterType: 'lowpass',
  frequency: 320,
  quality: 0.9,
  level: 0.6,
  sways: [
    { target: 'loudness', hertz: 3.1, depth: 0.12 },
    { target: 'loudness', hertz: 0.37, depth: 0.2 },
    { target: 'brightness', hertz: 1.3, depth: 60 },
  ],
});

/** Water slapping a moving hull: a soft mid band that laps in an uneven rhythm. */
const shipWater = noiseBed({
  colour: 'pink',
  filterType: 'bandpass',
  frequency: 480,
  quality: 0.9,
  level: 0.4,
  sways: [
    { target: 'loudness', hertz: 0.61, depth: 0.35 },
    { target: 'loudness', hertz: 0.37, depth: 0.25 },
  ],
});

/** An airship's engine: a low, even purr that comes and goes as the propellers beat, with no edge to it. */
const airshipHum = noiseBed({
  colour: 'brown',
  filterType: 'bandpass',
  frequency: 150,
  quality: 2.2,
  level: 0.5,
  sways: [
    { target: 'loudness', hertz: 2.1, depth: 0.3 },
    { target: 'loudness', hertz: 0.11, depth: 0.2 },
    { target: 'brightness', hertz: 0.09, depth: 20 },
  ],
});

/** Cart wheels on a track: a low rumble that wobbles with the ruts. */
const cartRumble = noiseBed({
  colour: 'brown',
  filterType: 'lowpass',
  frequency: 300,
  quality: 0.7,
  level: 0.4,
  sways: [{ target: 'loudness', hertz: 2.3, depth: 0.25 }],
});

/** A train rolling: a steady, low rail roar under the chuffs. */
const trainRolling = noiseBed({
  colour: 'brown',
  filterType: 'bandpass',
  frequency: 220,
  quality: 0.8,
  level: 0.45,
  sways: [{ target: 'loudness', hertz: 1.7, depth: 0.15 }],
});

export const bedRecipes: Readonly<Record<BedName, BedRecipe>> = { seaWash, windInTrees, furnaceRoar, shipWater, airshipHum, cartRumble, trainRolling };

/** One line on what each bed imitates, for the debug window and the audio preview. */
export const bedDescriptions: Readonly<Record<BedName, string>> = {
  seaWash: 'Waves washing on the shore',
  windInTrees: 'Wind through the trees',
  furnaceRoar: "The smelter's furnace roaring",
  shipWater: "Water lapping a ship's hull",
  airshipHum: "An airship's engine purring overhead",
  cartRumble: 'Cart wheels rumbling on the track',
  trainRolling: 'A train rolling on the rails',
};
