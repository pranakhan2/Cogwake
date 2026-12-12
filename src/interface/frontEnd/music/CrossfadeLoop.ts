// Plays one song round and round without a seam. The `loop` attribute
// leaves a short gap at the loop point with MP3 (the format pads its start
// and end with silence), and this song also fades out at its end while it
// starts at full strength. So two players take turns: shortly before the
// one playing reaches its end, the other starts from the top and the two
// cross-fade. Both stream the file rather than decoding all of it first.

/** Long enough to bridge the song's fading tail; short enough that the end still sounds like an end. */
export const loopCrossfadeSeconds = 2.5;

interface Deck {
  readonly audio: HTMLAudioElement;
  readonly gain: GainNode;
}

export class CrossfadeLoop {
  private readonly decks: readonly [Deck, Deck];
  private activeIndex: 0 | 1 = 0;
  private isHandingOver = false;
  private playing = false;

  constructor(
    private readonly context: AudioContext,
    destination: AudioNode,
    urls: readonly string[],
  ) {
    this.decks = [this.createDeck(urls, destination), this.createDeck(urls, destination)];
    for (const deck of this.decks) {
      deck.audio.addEventListener('timeupdate', () => this.handOverNearTheEnd(deck));
    }
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  /**
   * Starts the song from where it stands; must run inside a gesture's
   * handler the first time. The resting player is started and paused in the
   * same gesture, because iPad Safari lets a player start later by itself
   * only once a gesture has started it.
   */
  async play(): Promise<void> {
    const active = this.active;
    const resting = this.resting;
    active.gain.gain.value = 1;
    resting.gain.gain.value = 0;
    active.audio.preload = 'auto';
    // Both play() calls are made now, inside the gesture; neither waits for the other to load.
    const starting = active.audio.play();
    void resting.audio.play().then(
      () => resting.audio.pause(),
      () => undefined,
    );
    await starting;
    this.playing = true;
  }

  /** Both players stop where they are (a hidden tab, or the music's end). */
  pause(): void {
    for (const deck of this.decks) {
      deck.audio.pause();
    }
    this.playing = false;
    this.isHandingOver = false;
  }

  /** Carries on after `pause`. */
  resume(): void {
    void this.active.audio.play().then(() => {
      this.playing = true;
    }, () => undefined);
  }

  private get active(): Deck {
    return this.decks[this.activeIndex];
  }

  private get resting(): Deck {
    return this.decks[this.activeIndex === 0 ? 1 : 0];
  }

  private handOverNearTheEnd(deck: Deck): void {
    const { audio } = deck;
    if (deck !== this.active || this.isHandingOver || !Number.isFinite(audio.duration)) {
      return;
    }
    if (audio.currentTime < audio.duration - loopCrossfadeSeconds) {
      return;
    }
    this.isHandingOver = true;
    const outgoing = deck;
    const incoming = this.resting;
    const now = this.context.currentTime;
    incoming.audio.currentTime = 0;
    incoming.gain.gain.cancelScheduledValues(now);
    incoming.gain.gain.setValueAtTime(0, now);
    incoming.gain.gain.linearRampToValueAtTime(1, now + loopCrossfadeSeconds);
    outgoing.gain.gain.cancelScheduledValues(now);
    outgoing.gain.gain.setValueAtTime(outgoing.gain.gain.value, now);
    outgoing.gain.gain.linearRampToValueAtTime(0, now + loopCrossfadeSeconds);
    void incoming.audio.play().then(
      () => {
        this.activeIndex = this.activeIndex === 0 ? 1 : 0;
        window.setTimeout(() => {
          outgoing.audio.pause();
          outgoing.audio.currentTime = 0;
          this.isHandingOver = false;
        }, loopCrossfadeSeconds * 1000);
      },
      // The browser would not start the other player: loop the same one from the top instead.
      () => {
        outgoing.gain.gain.cancelScheduledValues(now);
        outgoing.gain.gain.setValueAtTime(1, now);
        audio.currentTime = 0;
        this.isHandingOver = false;
      },
    );
  }

  private createDeck(urls: readonly string[], destination: AudioNode): Deck {
    const audio = document.createElement('audio');
    // Nothing is fetched until the song is first played, so it never competes with the splash.
    audio.preload = 'none';
    for (const url of urls) {
      const source = document.createElement('source');
      source.src = url;
      source.type = mediaTypeOf(url);
      audio.append(source);
    }
    const gain = this.context.createGain();
    gain.gain.value = 0;
    this.context.createMediaElementSource(audio).connect(gain);
    gain.connect(destination);
    return { audio, gain };
  }
}

function mediaTypeOf(url: string): string {
  if (url.endsWith('.m4a')) {
    return 'audio/mp4';
  }
  return url.endsWith('.ogg') ? 'audio/ogg' : 'audio/mpeg';
}
