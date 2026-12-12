// The sound settings are kept with the other preferences and survive a reload.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Preferences } from '../../src/session/preferences';
import { defaultSoundPreferences, soundPreferencesFrom } from '../../src/session/soundPreferences';

/** A stand-in for the browser's localStorage, so the preferences can be stored and read back. */
class MemoryStorage {
  readonly items = new Map<string, string>();
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

const globals = globalThis as { window?: unknown };
let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  globals.window = { localStorage: storage };
});

afterEach(() => {
  delete globals.window;
});

describe('sound settings', () => {
  it('start on, at a modest level', () => {
    const sound = new Preferences().sound;
    expect(sound.soundOn).toBe(true);
    expect(sound.effectsVolume).toBeGreaterThan(0.3);
    expect(sound.effectsVolume).toBeLessThan(1);
    expect(sound.ambienceVolume).toBeLessThan(sound.effectsVolume);
  });

  it('are stored and read back after a reload, beside the quality setting', () => {
    const preferences = new Preferences();
    preferences.setQuality('low');
    preferences.setSound({ soundOn: false, effectsVolume: 0.3 });
    preferences.setSound({ ambienceVolume: 0.9 });
    const reloaded = new Preferences();
    expect(reloaded.quality).toBe('low');
    expect(reloaded.sound).toMatchObject({ soundOn: false, effectsVolume: 0.3, ambienceVolume: 0.9 });
  });

  it('announce a change, and only a real one', () => {
    const preferences = new Preferences();
    let changes = 0;
    preferences.soundChanged.add(() => (changes += 1));
    preferences.setSound({ effectsVolume: 0.2 });
    preferences.setSound({ effectsVolume: 0.2 });
    expect(changes).toBe(1);
  });

  it('keep volumes between 0 and 1 and fall back to defaults for damaged values', () => {
    expect(soundPreferencesFrom({ soundOn: 'yes', effectsVolume: 7, ambienceVolume: Number.NaN })).toMatchObject({
      soundOn: defaultSoundPreferences.soundOn,
      effectsVolume: 1,
      ambienceVolume: defaultSoundPreferences.ambienceVolume,
    });
    expect(soundPreferencesFrom(null)).toEqual(defaultSoundPreferences);
  });

  it('an old preferences record without sound settings keeps its quality and gets the default sound', () => {
    storage.setItem('cogwake.preferences', JSON.stringify({ quality: 'high' }));
    const preferences = new Preferences();
    expect(preferences.quality).toBe('high');
    expect(preferences.sound).toEqual(defaultSoundPreferences);
  });
});
