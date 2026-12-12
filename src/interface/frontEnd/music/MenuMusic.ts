// The song that plays on the splash and the title screens ("Gilded
// Switchyard", see menuTheme.ts), looping seamlessly, and fades away as a
// game begins. It follows the music volume and "Mute all".
//
// Browsers, iPad Safari above all, allow no sound before the player's first
// touch or key press. So the music tries to start by itself (a desktop
// browser may allow it) once the splash's logo has loaded, and otherwise
// starts on the first tap anywhere, without a "tap to start" gate, so the
// splash runs by itself.
//
// The song plays through Web Audio, because iPad Safari ignores the volume
// of an <audio> element. The output (the AudioContext and the node to play
// into) is passed in, so a shared sound engine could own the context. With
// no song in public/audio the music stays silent and creates nothing.

import type { Preferences } from '../../../session/preferences';
import { CrossfadeLoop } from './CrossfadeLoop';
import { menuThemeUrls } from './menuThemeUrls';

/** How long the music takes to fade away when a game starts. */
export const musicFadeOutSeconds = 1.5;
/** Volume changes glide over this long, so a slider never clicks. */
const volumeGlideSeconds = 0.1;
/** The music fades in gently on its first start rather than arriving at full level. */
const fadeInSeconds = 2;

export interface MusicOutput {
  readonly context: AudioContext;
  /** Where the music's own volume control connects: the speakers, or a music bus. */
  readonly destination: AudioNode;
}

/** Where the music stands, for the browser checks. */
export type MusicState = 'noSong' | 'waitingForATap' | 'playing' | 'fadedOut';

export interface MusicReadout {
  readonly state: MusicState;
  /** The music's level now, after volume and mute (0 when silent). */
  readonly level: number;
  readonly isPlaying: boolean;
}

const firstGestureEvents = ['pointerdown', 'keydown', 'touchend'] as const;

function ownOutput(): MusicOutput {
  const context = new AudioContext();
  return { context, destination: context.destination };
}

export class MenuMusic {
  private loop: CrossfadeLoop | null = null;
  private output: MusicOutput | null = null;
  private volume: GainNode | null = null;
  private state: MusicState;
  private readonly tryOnGesture = () => this.tryToPlay();

  constructor(
    private readonly preferences: Preferences,
    private readonly trackUrls: readonly string[] = menuThemeUrls(),
    private readonly createOutput: () => MusicOutput = ownOutput,
  ) {
    this.state = trackUrls.length === 0 ? 'noSong' : 'waitingForATap';
  }

  /**
   * Starts on the first touch, click or key press, or by itself once
   * `splashReady` settles if the browser allows sound without one.
   */
  start(splashReady: Promise<void>): void {
    if (this.state !== 'waitingForATap') {
      return;
    }
    for (const eventName of firstGestureEvents) {
      window.addEventListener(eventName, this.tryOnGesture, { capture: true });
    }
    this.preferences.soundChanged.add(() => this.followVolumeSettings(volumeGlideSeconds));
    document.addEventListener('visibilitychange', () => this.followPageVisibility());
    void splashReady.then(() => this.tryToPlayWithoutATap());
  }

  get readout(): MusicReadout {
    return { state: this.state, level: this.volume?.gain.value ?? 0, isPlaying: this.loop?.isPlaying ?? false };
  }

  /** Fades away over `seconds` and stops for good: the game has its own sound. */
  fadeOutAndStop(seconds = musicFadeOutSeconds): void {
    if (this.state === 'noSong') {
      return;
    }
    this.state = 'fadedOut';
    this.stopListeningForGestures();
    const { volume, output, loop } = this;
    if (volume === null || output === null || loop === null) {
      return;
    }
    rampTo(volume, output.context, 0, seconds);
    window.setTimeout(() => {
      loop.pause();
      volume.disconnect();
    }, seconds * 1000);
  }

  /** Only if the browser already allows sound: otherwise an AudioContext made now would just complain. */
  private tryToPlayWithoutATap(): void {
    const activation = (navigator as { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (activation === undefined || activation.hasBeenActive) {
      this.tryToPlay();
    }
  }

  /** Must run inside the gesture's own event handler: iPad Safari only unlocks sound there. */
  private tryToPlay(): void {
    if (this.state !== 'waitingForATap') {
      return;
    }
    const { loop, output } = this.prepare();
    void output.context.resume().catch(() => undefined);
    loop.play().then(
      () => this.notePlaying(),
      // Not allowed yet: the next gesture tries again.
      () => undefined,
    );
  }

  private notePlaying(): void {
    if (this.state !== 'waitingForATap') {
      return;
    }
    this.state = 'playing';
    this.stopListeningForGestures();
    this.followVolumeSettings(fadeInSeconds);
  }

  private prepare(): { loop: CrossfadeLoop; output: MusicOutput } {
    if (this.loop !== null && this.output !== null) {
      return { loop: this.loop, output: this.output };
    }
    const output = this.createOutput();
    const volume = output.context.createGain();
    volume.gain.value = 0;
    volume.connect(output.destination);
    const loop = new CrossfadeLoop(output.context, volume, this.trackUrls);
    this.output = output;
    this.volume = volume;
    this.loop = loop;
    return { loop, output };
  }

  private followVolumeSettings(glideSeconds: number): void {
    const { volume, output } = this;
    if (volume === null || output === null || this.state !== 'playing') {
      return;
    }
    const sound = this.preferences.sound;
    rampTo(volume, output.context, sound.soundOn ? sound.musicVolume : 0, glideSeconds);
  }

  /** A hidden tab falls silent and picks up again when the player comes back. */
  private followPageVisibility(): void {
    if (this.state !== 'playing' || this.loop === null) {
      return;
    }
    if (document.visibilityState === 'hidden') {
      this.loop.pause();
    } else {
      this.loop.resume();
    }
  }

  private stopListeningForGestures(): void {
    for (const eventName of firstGestureEvents) {
      window.removeEventListener(eventName, this.tryOnGesture, { capture: true });
    }
  }
}

function rampTo(volume: GainNode, context: AudioContext, level: number, seconds: number): void {
  const now = context.currentTime;
  volume.gain.cancelScheduledValues(now);
  volume.gain.setValueAtTime(volume.gain.value, now);
  volume.gain.linearRampToValueAtTime(level, now + seconds);
}
