// Renders every sound offline, faster than real time, exactly as the game
// would play it: once dry (the recipe alone, to judge its shape and length)
// and once through the game's mixing graph at the default volumes (to judge
// its real level, room tail included). Used by scripts/audioPreview.mjs in
// a headless browser to check every sound and write the WAV preview files.

import { bedDescriptions, bedRecipes, type BedName } from '../recipes/bedRecipes';
import { AudioGraph } from '../engine/AudioGraph';
import { definitionOf, soundNames, type SoundName } from '../soundCatalogue';
import { NoiseBank } from '../synthesis/noiseBank';
import { ordinaryDetails, type SoundDetails } from '../synthesis/soundRecipe';
import { measureRendering, problemsWithRendering, type DurationRange, type RenderingMeasurements } from './renderingChecks';
import { encodeMonoWav, mixDownAtHalfRate } from './wavEncoding';
import { defaultSoundPreferences } from '../../session/soundPreferences';

const sampleRate = 48000;
/** Time after a sound's end for the room's tail to die away in the mixed rendering. */
const roomTailAllowanceSeconds = 1.8;
const bedRenderSeconds = 5;
const bedFadeSeconds = 0.6;
/** A fixed seed, so every run renders the same variation of each sound. */
const variationSeed = 20261212;

/** Details for sounds that change with them, so the preview plays a typical case. */
const previewDetails: Partial<Record<SoundName, Partial<SoundDetails>>> = {
  trackLaid: { count: 8 },
  roadLaid: { count: 6 },
  speedChange: { count: 3 },
};

const expectedDurations: Record<'interface' | 'world' | 'ambience' | 'bed', DurationRange> = {
  interface: { shortestSeconds: 0.03, longestSeconds: 2.5 },
  world: { shortestSeconds: 0.05, longestSeconds: 3 },
  ambience: { shortestSeconds: 0.1, longestSeconds: 1.5 },
  bed: { shortestSeconds: bedRenderSeconds - 1, longestSeconds: bedRenderSeconds + 0.1 },
};

export interface RenderedSound {
  readonly name: string;
  readonly description: string;
  readonly dry: RenderingMeasurements;
  readonly mixed: RenderingMeasurements;
  readonly problems: readonly string[];
  /** The mixed rendering as a mono WAV file at half the sample rate. */
  readonly wav: Uint8Array;
}

/** Renders and checks every one-shot sound and every bed. */
export async function renderEverySound(): Promise<RenderedSound[]> {
  const rendered: RenderedSound[] = [];
  for (const name of soundNames) {
    rendered.push(await renderOneShot(name));
  }
  for (const name of Object.keys(bedRecipes) as BedName[]) {
    rendered.push(await renderBed(name));
  }
  return rendered;
}

async function renderOneShot(name: SoundName): Promise<RenderedSound> {
  const definition = definitionOf(name);
  const details = { ...ordinaryDetails, ...previewDetails[name] };
  const play = (context: BaseAudioContext, output: AudioNode) =>
    definition.recipe({ context, output, startTime: 0, random: seededRandom(variationSeed), noise: new NoiseBank(context) }, details);
  // A throwaway context, only to learn how long the recipe says it lasts.
  const probe = new OfflineAudioContext(1, 1, sampleRate);
  const dryEnd = play(probe, probe.destination);
  const dry = await render(dryEnd + 0.05, (context) => play(context, context.destination));
  const mixed = await render(dryEnd + roomTailAllowanceSeconds, (context) => {
    const graph = new AudioGraph(context);
    graph.setVolumes({ effects: defaultSoundPreferences.effectsVolume, ambience: defaultSoundPreferences.ambienceVolume });
    play(context, graph.buses[definition.bus]);
  });
  return summarise(name, definition.description, dry, mixed, expectedDurations[definition.bus]);
}

async function renderBed(name: BedName): Promise<RenderedSound> {
  const play = (context: BaseAudioContext, output: AudioNode) => {
    const fade = context.createGain();
    fade.gain.setValueAtTime(0, 0);
    fade.gain.linearRampToValueAtTime(1, bedFadeSeconds);
    fade.gain.setValueAtTime(1, bedRenderSeconds - bedFadeSeconds);
    fade.gain.linearRampToValueAtTime(0, bedRenderSeconds);
    fade.connect(output);
    bedRecipes[name]({ context, output: fade, startTime: 0, random: seededRandom(variationSeed), noise: new NoiseBank(context) }).stop(bedRenderSeconds);
  };
  const dry = await render(bedRenderSeconds + 0.05, (context) => play(context, context.destination));
  const mixed = await render(bedRenderSeconds + roomTailAllowanceSeconds, (context) => {
    const graph = new AudioGraph(context);
    graph.setVolumes({ effects: defaultSoundPreferences.effectsVolume, ambience: defaultSoundPreferences.ambienceVolume });
    play(context, graph.buses.ambience);
  });
  return summarise(name, bedDescriptions[name], dry, mixed, expectedDurations.bed);
}

async function render(seconds: number, draw: (context: OfflineAudioContext) => void): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  draw(context);
  return context.startRendering();
}

function summarise(name: string, description: string, dryBuffer: AudioBuffer, mixedBuffer: AudioBuffer, expected: DurationRange): RenderedSound {
  const channelsOf = (buffer: AudioBuffer) => Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel));
  const dry = measureRendering(channelsOf(dryBuffer), sampleRate);
  const mixed = measureRendering(channelsOf(mixedBuffer), sampleRate);
  const problems = [...problemsWithRendering(dry, expected).map((problem) => `dry: ${problem}`), ...problemsWithRendering(mixed, { shortestSeconds: 0, longestSeconds: Infinity }).map((problem) => `mixed: ${problem}`)];
  return { name, description, dry, mixed, problems, wav: encodeMonoWav(mixDownAtHalfRate(channelsOf(mixedBuffer)), sampleRate / 2) };
}

/** A small deterministic generator (mulberry32), so the preview is the same on every run. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
