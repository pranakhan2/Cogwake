// Plays named one-shot sounds: asks the voice limiter, gives each voice its
// own loudness and stereo position, runs the recipe into it, and disconnects
// the voice once it has fallen silent so finished sounds never pile up in
// the audio graph. Also counts every sound played, for the debug window and
// the browser checks.

import { definitionOf, type SoundName } from '../soundCatalogue';
import { NoiseBank } from '../synthesis/noiseBank';
import { ordinaryDetails, type SoundDetails } from '../synthesis/soundRecipe';
import type { AudioGraph } from './AudioGraph';
import { VoiceLimiter, type ActiveVoice } from './VoiceLimiter';

/** Most one-shot voices of every kind together; beyond this the quietest requests are simply not played. */
const overallVoiceLimit = 28;
/** Below this loudness a sound would be inaudible in the mix; it is not worth a voice. */
const inaudibleGain = 0.01;
/** Extra time after a voice's end before it is disconnected, for the room's tail to clear the voice's own nodes. */
const disconnectMarginSeconds = 0.1;

export interface PlayRequest {
  /** Audio-clock time to start; now if left out. Rhythms schedule a little ahead for steady timing. */
  readonly startTime?: number;
  /** 0 to 1: how loud from where it is (see screenMix). */
  readonly gain?: number;
  /** -1 (left) to 1 (right). */
  readonly pan?: number;
  readonly details?: Partial<SoundDetails>;
}

interface PlayingVoice {
  readonly endsAt: number;
  readonly input: GainNode;
  readonly panner: StereoPannerNode;
}

export class SoundPlayer {
  private readonly limiter = new VoiceLimiter((name) => definitionOf(name as SoundName), overallVoiceLimit);
  private readonly noise: NoiseBank;
  private readonly playing: PlayingVoice[] = [];
  private readonly countsByName = new Map<SoundName, number>();

  constructor(private readonly graph: AudioGraph) {
    this.noise = new NoiseBank(graph.context);
  }

  /** Plays the sound if the limits allow; true if it was played. */
  play(name: SoundName, request: PlayRequest = {}): boolean {
    const context = this.graph.context;
    const startTime = Math.max(request.startTime ?? context.currentTime, context.currentTime);
    const gain = request.gain ?? 1;
    if (gain < inaudibleGain || this.limiter.refusalFor(name, startTime) !== null) {
      return false;
    }
    const definition = definitionOf(name);
    const input = context.createGain();
    input.gain.value = gain;
    const panner = context.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, request.pan ?? 0));
    input.connect(panner);
    panner.connect(this.graph.buses[definition.bus]);
    const endsAt = definition.recipe({ context, output: input, startTime, random: Math.random, noise: this.noise }, { ...ordinaryDetails, ...request.details });
    this.limiter.start(name, startTime, endsAt);
    this.playing.push({ endsAt, input, panner });
    this.countsByName.set(name, (this.countsByName.get(name) ?? 0) + 1);
    return true;
  }

  /** Disconnects voices that have finished; call regularly (every update is fine). */
  releaseFinished(): void {
    const now = this.graph.context.currentTime;
    for (let index = this.playing.length - 1; index >= 0; index -= 1) {
      const voice = this.playing[index];
      if (voice !== undefined && voice.endsAt + disconnectMarginSeconds <= now) {
        voice.input.disconnect();
        voice.panner.disconnect();
        this.playing.splice(index, 1);
      }
    }
  }

  /** The voices sounding now, for the debug window. */
  activeVoices(): readonly ActiveVoice[] {
    return this.limiter.activeAt(this.graph.context.currentTime);
  }

  /** How many times each sound has played since the game began. */
  playCounts(): ReadonlyMap<SoundName, number> {
    return this.countsByName;
  }

  get noiseBank(): NoiseBank {
    return this.noise;
  }
}
