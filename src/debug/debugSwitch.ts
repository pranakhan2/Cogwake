// Switches the debug mode on and off. This small file is part of the game's
// main bundle; everything else in src/debug is downloaded only when the
// debug mode is switched on (dynamic import), so it costs nothing when off.
//
// Ways to switch it on:
// - `?debug=1` in the address (remembered until switched off; `?debug=0` forgets it),
// - "Debug mode" in the game menu,
// - the backquote key (`) on a keyboard, which afterwards shows and hides the window,
// - a four-finger tap, or holding a finger on the island name for two seconds.
// The debug window's "Off" button and the game menu switch it off again.

import type { DebugHost } from './DebugContext';
import type { RunningDebugMode } from './DebugMode';

export interface DebugSwitch {
  readonly isOn: boolean;
  toggle(): void;
}

const rememberedStorageKey = 'cogwake.debug';
/** The interface's island name in the storage bar; holding it is the deliberate touch gesture. */
const islandNameSelector = '.storage-bar__island';
const longPressMilliseconds = 2000;
/** A press that wanders further than this is a drag, not a long press. */
const longPressTolerancePixels = 12;
const fingersForTheTapGesture = 4;

export function installDebugSwitch(host: DebugHost): DebugSwitch {
  let running: RunningDebugMode | null = null;
  let isOn = false;

  const switchOn = async (openWindow: boolean) => {
    isOn = true;
    remember(true);
    if (running === null) {
      const debugMode = await import('./DebugMode');
      running ??= debugMode.startDebugMode(host, switchOff);
    }
    if (openWindow) {
      running.openWindow();
    }
  };
  const switchOff = () => {
    isOn = false;
    remember(false);
    running?.stop();
    running = null;
    const address = new URL(window.location.href);
    if (address.searchParams.has('debug')) {
      address.searchParams.delete('debug');
      window.history.replaceState(null, '', address.toString());
    }
  };
  const openOrShowWindow = () => (running === null ? void switchOn(true) : running.toggleWindow());

  if (isRequestedByAddressOrRemembered()) {
    void switchOn(false);
  }
  listenForBackquote(openOrShowWindow);
  listenForFourFingerTap(() => void switchOn(true));
  listenForLongPressOnIslandName(() => void switchOn(true));

  return {
    get isOn() {
      return isOn;
    },
    toggle: () => (isOn ? switchOff() : void switchOn(true)),
  };
}

function isRequestedByAddressOrRemembered(): boolean {
  const requested = new URLSearchParams(window.location.search).get('debug');
  if (requested === '1') {
    return true;
  }
  if (requested === '0') {
    remember(false);
    return false;
  }
  try {
    return window.localStorage.getItem(rememberedStorageKey) === 'on';
  } catch {
    return false;
  }
}

function remember(on: boolean): void {
  try {
    if (on) {
      window.localStorage.setItem(rememberedStorageKey, 'on');
    } else {
      window.localStorage.removeItem(rememberedStorageKey);
    }
  } catch {
    // Without storage the debug mode lasts until the page closes.
  }
}

function listenForBackquote(onPress: () => void): void {
  window.addEventListener('keydown', (event) => {
    const isTyping = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement;
    if (event.code === 'Backquote' && !isTyping && !event.repeat) {
      onPress();
    }
  });
}

function listenForFourFingerTap(onTap: () => void): void {
  window.addEventListener(
    'touchstart',
    (event) => {
      if (event.touches.length === fingersForTheTapGesture) {
        onTap();
      }
    },
    { capture: true, passive: true },
  );
}

function listenForLongPressOnIslandName(onLongPress: () => void): void {
  let timer: number | null = null;
  let start: { readonly x: number; readonly y: number } | null = null;
  const cancel = () => {
    if (timer !== null) {
      window.clearTimeout(timer);
    }
    timer = null;
    start = null;
  };
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (event.target instanceof Element && event.target.closest(islandNameSelector) !== null) {
        start = { x: event.clientX, y: event.clientY };
        timer = window.setTimeout(() => {
          cancel();
          onLongPress();
        }, longPressMilliseconds);
      }
    },
    { capture: true },
  );
  window.addEventListener(
    'pointermove',
    (event) => {
      if (start !== null && Math.hypot(event.clientX - start.x, event.clientY - start.y) > longPressTolerancePixels) {
        cancel();
      }
    },
    { capture: true, passive: true },
  );
  window.addEventListener('pointerup', cancel, { capture: true });
  window.addEventListener('pointercancel', cancel, { capture: true });
}
