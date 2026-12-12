// The song that plays, looping, on the splash and the title screens, and
// fades away as a game begins. It follows the music volume and "Mute all".
//
// Browsers, iPad Safari above all, allow no sound before the player's first
// touch or key press. So the music tries to start at once (a desktop browser
// may allow it), and otherwise starts on the first tap anywhere, without a
// "tap to start" gate, so the splash can run by itself.
//
// The song plays through Web Audio, because iPad Safari ignores the volume
// of an <audio> element. The output (the AudioContext and the node to play
// into) is passed in, so the game's own sound engine can share its context
// and unlock once it is ready. With no song in public/audio the music stays
// silent and creates nothing.

import type { Preferences } from '../../../session/preferences';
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

const firstGestureEvents = ['pointerdown', 'keydown', 'touchend'] as const;

function ownOutput(): MusicOutput {
  const context = new AudioContext();
  return { context, destination: context.destination };
}

export class MenuMusic {
  private audio: HTMLAudioElement | null = null;
  private output: MusicOutput | null = null;
  private volume: GainNode | null = null;
  private isPlaying = false;
  private hasStopped = false;
  private readonly tryOnGesture = () => this.tryToPlay();

  constructor(
    private readonly preferences: Preferences,
    private readonly trackUrls: readonly string[] = menuThemeUrls(),
    private readonly createOutput: () => MusicOutput = ownOutput,
  ) {}

  /** Starts now if the browser allows it, otherwise on the first touch, click or key press. */
  start(): void {
    if (this.trackUrls.length === 0 || this.hasStopped) {
      return;
    }
    for (const eventName of firstGestureEvents) {
      window.addEventListener(eventName, this.tryOnGesture, { capture: true });
    }
    this.preferences.soundChanged.add(() => this.followVolumeSettings(volumeGlideSeconds));
    document.addEventListener('visibilitychange', () => this.followPageVisibility());
    this.tryToPlay();
  }

  /** Fades away over `seconds` and stops for good: the game has its own sound. */
  fadeOutAndStop(seconds = musicFadeOutSeconds): void {
    this.hasStopped = true;
    this.stopListeningForGestures();
    const { volume, output, audio } = this;
    if (volume === null || output === null || audio === null) {
      return;
    }
    const now = output.context.currentTime;
    volume.gain.cancelScheduledValues(now);
    volume.gain.setValueAtTime(volume.gain.value, now);
    volume.gain.linearRampToValueAtTime(0, now + seconds);
    window.setTimeout(() => {
      audio.pause();
      volume.disconnect();
    }, seconds * 1000);
  }

  /** Must run inside the gesture's own event handler: iPad Safari only unlocks sound there. */
  private tryToPlay(): void {
    if (this.isPlaying || this.hasStopped) {
      return;
    }
    const { audio, output } = this.prepare();
    void output.context.resume().catch(() => undefined);
    audio.play().then(
      () => this.notePlaying(),
      // Not allowed yet: the next gesture tries again.
      () => undefined,
    );
  }

  private notePlaying(): void {
    if (this.isPlaying) {
      return;
    }
    this.isPlaying = true;
    this.stopListeningForGestures();
    this.followVolumeSettings(fadeInSeconds);
  }

  private prepare(): { audio: HTMLAudioElement; output: MusicOutput } {
    if (this.audio !== null && this.output !== null) {
      return { audio: this.audio, output: this.output };
    }
    const audio = document.createElement('audio');
    audio.loop = true;
    audio.preload = 'auto';
    for (const url of this.trackUrls) {
      const source = document.createElement('source');
      source.src = url;
      source.type = mediaTypeOf(url);
      audio.append(source);
    }
    const output = this.createOutput();
    const volume = output.context.createGain();
    volume.gain.value = 0;
    output.context.createMediaElementSource(audio).connect(volume);
    volume.connect(output.destination);
    this.audio = audio;
    this.output = output;
    this.volume = volume;
    return { audio, output };
  }

  private followVolumeSettings(glideSeconds: number): void {
    const { volume, output } = this;
    if (volume === null || output === null || this.hasStopped) {
      return;
    }
    const sound = this.preferences.sound;
    const level = sound.soundOn ? sound.musicVolume : 0;
    const now = output.context.currentTime;
    volume.gain.cancelScheduledValues(now);
    volume.gain.setValueAtTime(volume.gain.value, now);
    volume.gain.linearRampToValueAtTime(level, now + glideSeconds);
  }

  /** A hidden tab falls silent and picks up again when the player comes back. */
  private followPageVisibility(): void {
    if (!this.isPlaying || this.hasStopped || this.audio === null) {
      return;
    }
    if (document.visibilityState === 'hidden') {
      this.audio.pause();
    } else {
      void this.audio.play().catch(() => undefined);
    }
  }

  private stopListeningForGestures(): void {
    for (const eventName of firstGestureEvents) {
      window.removeEventListener(eventName, this.tryOnGesture, { capture: true });
    }
  }
}

function mediaTypeOf(url: string): string {
  if (url.endsWith('.m4a')) {
    return 'audio/mp4';
  }
  return url.endsWith('.ogg') ? 'audio/ogg' : 'audio/mpeg';
}
