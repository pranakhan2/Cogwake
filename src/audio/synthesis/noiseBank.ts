// Short buffers of generated noise, made once per audio context and shared
// by every sound: white (hiss, sparkle), pink (steam, wind, sea; softer, as
// much energy per octave) and brown (rumble, roar; mostly low). Two seconds
// each, played from a random offset, so loops never repeat audibly.

export type NoiseColour = 'white' | 'pink' | 'brown';

const noiseBufferSeconds = 2;
/** Brown noise is an integration of white noise; this leak keeps it from drifting away from zero. */
const brownNoiseLeak = 0.02;

export class NoiseBank {
  private readonly buffers = new Map<NoiseColour, AudioBuffer>();

  constructor(private readonly context: BaseAudioContext) {}

  buffer(colour: NoiseColour): AudioBuffer {
    let buffer = this.buffers.get(colour);
    if (buffer === undefined) {
      buffer = createNoiseBuffer(this.context, colour);
      this.buffers.set(colour, buffer);
    }
    return buffer;
  }

  /** A playing noise source, started at `startTime` from a random point in the buffer, stopped at `stopTime`. */
  source(colour: NoiseColour, startTime: number, stopTime: number | null, random: () => number): AudioBufferSourceNode {
    const source = this.context.createBufferSource();
    source.buffer = this.buffer(colour);
    source.loop = true;
    source.start(startTime, random() * noiseBufferSeconds);
    if (stopTime !== null) {
      source.stop(stopTime);
    }
    return source;
  }
}

function createNoiseBuffer(context: BaseAudioContext, colour: NoiseColour): AudioBuffer {
  const length = Math.round(context.sampleRate * noiseBufferSeconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  const fill = colour === 'white' ? fillWhite : colour === 'pink' ? fillPink : fillBrown;
  fill(samples);
  centreAndNormalise(samples);
  return buffer;
}

function fillWhite(samples: Float32Array): void {
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.random() * 2 - 1;
  }
}

/**
 * Paul Kellet's pink filter: white noise through six leaky one-pole filters
 * whose sum falls by 3 dB an octave. Each pair is (pole, white noise share).
 */
const pinkFilterStages: readonly (readonly [number, number])[] = [
  [0.99886, 0.0555179],
  [0.99332, 0.0750759],
  [0.969, 0.153852],
  [0.8665, 0.3104856],
  [0.55, 0.5329522],
  [-0.7616, -0.016898],
];
const pinkDirectShare = 0.5362;
const pinkDelayedShare = 0.115926;

function fillPink(samples: Float32Array): void {
  const stageLevels = pinkFilterStages.map(() => 0);
  let delayedWhite = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const white = Math.random() * 2 - 1;
    let sum = delayedWhite + white * pinkDirectShare;
    pinkFilterStages.forEach(([pole, share], stage) => {
      const level = pole * (stageLevels[stage] ?? 0) + white * share;
      stageLevels[stage] = level;
      sum += level;
    });
    samples[index] = sum;
    delayedWhite = white * pinkDelayedShare;
  }
}

function fillBrown(samples: Float32Array): void {
  let level = 0;
  for (let index = 0; index < samples.length; index += 1) {
    level = (level + (Math.random() * 2 - 1) * brownNoiseLeak) / (1 + brownNoiseLeak);
    samples[index] = level;
  }
}

/** Noise with any constant offset would thump when it starts and stops; a common peak lets recipes mix colours by ear. */
function centreAndNormalise(samples: Float32Array): void {
  let total = 0;
  for (const sample of samples) {
    total += sample;
  }
  const mean = total / samples.length;
  let peak = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const centred = (samples[index] ?? 0) - mean;
    samples[index] = centred;
    peak = Math.max(peak, Math.abs(centred));
  }
  const scale = peak > 0 ? 0.9 / peak : 1;
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = (samples[index] ?? 0) * scale;
  }
}
