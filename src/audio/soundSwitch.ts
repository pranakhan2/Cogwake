// Starts sound on the player's first touch, click or key press. This small
// file is part of the game's main bundle; the sound system itself (every
// recipe, the world listening, the ambience) is downloaded only then, with a
// dynamic import, so it costs nothing before it could be heard.
//
// Browsers, and iOS Safari above all, only let a page make sound after a
// gesture, and only if the audio context is created or resumed inside that
// gesture's handler. So the context is made here, synchronously, and handed
// to the system once it has loaded. Every later gesture resumes the context
// if iOS has suspended or "interrupted" it (a phone call, Siri, another app).
// When the page is hidden the context is suspended to save the battery.
// The context asks to be "ambient" audio where the browser offers it: it then
// mixes with the player's own music and obeys the ringer switch, which is
// the polite thing for a game; nothing tries to get round the switch.

import type { GameSession } from '../session';
import type { RunningSoundSystem, SoundSystemHost } from './SoundSystem';
import type { InterfaceHooks } from './interface/InterfaceSounds';
import type { SoundName } from './soundCatalogue';

export interface SoundSwitch {
  /** Lets the interface's presses, panels and advice be heard, once the interface is mounted. */
  connectInterface(hooks: InterfaceHooks): void;
  /** Plays an interface sound by name; does nothing before sound has started. */
  playInterfaceSound(name: SoundName): void;
  /** The running system, for the debug window; null until the first gesture. */
  readonly system: RunningSoundSystem | null;
  /** The audio context's state ('running', 'suspended', 'interrupted'), or 'not started'. */
  readonly contextState: string;
}

/** The gestures that count as user activation in every browser, iOS Safari included. */
const unlockingGestures = ['pointerup', 'touchend', 'click', 'keydown'] as const;

interface AudioSessionNavigator {
  readonly audioSession?: { type: string };
}

/** Whether the page is still within the moments after a gesture (where the browser reports it). */
interface UserActivationNavigator {
  readonly userActivation?: { readonly isActive: boolean };
}

export function installSoundSwitch(host: SoundSystemHost): SoundSwitch {
  const { session } = host;
  let context: AudioContext | null = null;
  let system: RunningSoundSystem | null = null;
  let interfaceHooks: InterfaceHooks | null = null;

  const wakeUp = () => {
    if (!session.preferences.sound.soundOn || document.visibilityState !== 'visible') {
      return;
    }
    if (context === null) {
      context = createUnlockedContext();
      void loadSystem(context);
    } else if (context.state !== 'running') {
      void context.resume().catch(() => undefined);
    }
  };
  const loadSystem = async (unlocked: AudioContext) => {
    const soundSystem = await import('./SoundSystem');
    system = soundSystem.startSoundSystem(unlocked, host);
    if (interfaceHooks !== null) {
      system.connectInterface(interfaceHooks);
    }
  };

  for (const gesture of unlockingGestures) {
    window.addEventListener(gesture, wakeUp, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void context?.suspend().catch(() => undefined);
    } else if (context !== null && session.preferences.sound.soundOn) {
      // Coming back is not a gesture: resume a context that exists, never create one. iOS may wait for the next touch.
      void context.resume().catch(() => undefined);
    }
  });
  followTheSoundSetting(session, () => context, wakeUp);
  // The tap on the title screen that started this game may still count as a gesture: start at once if so.
  if ((navigator as UserActivationNavigator).userActivation?.isActive === true) {
    wakeUp();
  }

  const soundSwitch: SoundSwitch = {
    connectInterface: (hooks) => {
      interfaceHooks = hooks;
      system?.connectInterface(hooks);
    },
    playInterfaceSound: (name) => system?.playInterfaceSound(name),
    get system() {
      return system;
    },
    get contextState() {
      return context?.state ?? 'not started';
    },
  };
  if (import.meta.env.DEV) {
    window.cogwakeSound = soundSwitch;
  }
  return soundSwitch;
}

/** Suspends the context once sound is switched off and its fade is done; wakes it when switched on. */
function followTheSoundSetting(session: GameSession, currentContext: () => AudioContext | null, wakeUp: () => void): void {
  /** A little longer than the system's mute fade, so the fade is heard through. */
  const suspendAfterMilliseconds = 400;
  session.preferences.soundChanged.add(() => {
    if (session.preferences.sound.soundOn) {
      wakeUp();
      return;
    }
    window.setTimeout(() => {
      const context = currentContext();
      if (context !== null && !session.preferences.sound.soundOn) {
        void context.suspend().catch(() => undefined);
      }
    }, suspendAfterMilliseconds);
  });
}

function createUnlockedContext(): AudioContext {
  const audioSession = (navigator as AudioSessionNavigator).audioSession;
  if (audioSession !== undefined) {
    audioSession.type = 'ambient';
  }
  const context = new AudioContext({ latencyHint: 'interactive' });
  // Older iOS versions unlock only once something has played inside the gesture: a single silent sample.
  const silentSample = context.createBufferSource();
  silentSample.buffer = context.createBuffer(1, 1, context.sampleRate);
  silentSample.connect(context.destination);
  silentSample.start();
  void context.resume().catch(() => undefined);
  return context;
}

declare global {
  interface Window {
    /** Development only: the sound switch, for the browser checks. */
    cogwakeSound?: SoundSwitch;
  }
}
