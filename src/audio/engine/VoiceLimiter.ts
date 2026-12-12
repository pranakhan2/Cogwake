// Decides whether a sound may start now, and remembers what is playing. Each
// sound has its own limit of simultaneous voices and its own cooldown, and
// all sounds together share an overall cap, so however busy the world gets
// the mix stays a handful of clear voices. Pure bookkeeping on times in
// seconds: no audio, so it is easy to test.

export interface VoiceRules {
  readonly maxVoices: number;
  readonly cooldownSeconds: number;
}

export interface ActiveVoice {
  readonly id: number;
  readonly name: string;
  readonly startedAt: number;
  readonly endsAt: number;
}

export type VoiceRefusal = 'coolingDown' | 'tooManyOfThisSound' | 'tooManyVoices';

export class VoiceLimiter {
  private readonly voices: ActiveVoice[] = [];
  private readonly lastStartByName = new Map<string, number>();
  private nextId = 1;

  constructor(
    private readonly rulesOf: (name: string) => VoiceRules,
    /** Most voices of all sounds together. */
    private readonly overallVoiceLimit: number,
  ) {}

  /** Why a sound may not start at `now`, or null if it may. */
  refusalFor(name: string, now: number): VoiceRefusal | null {
    this.forgetFinished(now);
    const rules = this.rulesOf(name);
    const lastStart = this.lastStartByName.get(name);
    if (lastStart !== undefined && now - lastStart < rules.cooldownSeconds) {
      return 'coolingDown';
    }
    if (this.voices.filter((voice) => voice.name === name).length >= rules.maxVoices) {
      return 'tooManyOfThisSound';
    }
    if (this.voices.length >= this.overallVoiceLimit) {
      return 'tooManyVoices';
    }
    return null;
  }

  /** Records a voice that was allowed to start (see `refusalFor`) and lasts until `endsAt`. */
  start(name: string, now: number, endsAt: number): ActiveVoice {
    const voice: ActiveVoice = { id: this.nextId, name, startedAt: now, endsAt };
    this.nextId += 1;
    this.voices.push(voice);
    this.lastStartByName.set(name, now);
    return voice;
  }

  /** Voices still sounding at `now`, oldest first. */
  activeAt(now: number): readonly ActiveVoice[] {
    this.forgetFinished(now);
    return this.voices;
  }

  private forgetFinished(now: number): void {
    for (let index = this.voices.length - 1; index >= 0; index -= 1) {
      const voice = this.voices[index];
      if (voice !== undefined && voice.endsAt <= now) {
        this.voices.splice(index, 1);
      }
    }
  }
}
