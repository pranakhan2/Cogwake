// The player's settings that outlive a single game, kept in localStorage
// beside the autosave: the graphics quality the world is drawn at, and the
// sound settings (see soundPreferences).

import { Signal } from './Signal';
import { changedSoundPreferences, soundPreferencesFrom, type SoundPreferences } from './soundPreferences';

/**
 * 'automatic' lets the world view choose a tier for the device; the others
 * force one. The world view maps each to its own quality tiers.
 */
export const qualityPreferences = ['automatic', 'low', 'medium', 'high'] as const;
export type QualityPreference = (typeof qualityPreferences)[number];

const preferencesStorageKey = 'cogwake.preferences';

interface StoredPreferences {
  readonly quality: QualityPreference;
  readonly sound: SoundPreferences;
}

export class Preferences {
  /** Emitted after the quality preference changes; read `quality` for the new value. */
  readonly qualityChanged = new Signal();
  /** Emitted after any sound setting changes; read `sound` for the new values. */
  readonly soundChanged = new Signal();

  private currentQuality: QualityPreference;
  private currentSound: SoundPreferences;

  constructor() {
    const stored = readStoredPreferences();
    this.currentQuality = stored.quality;
    this.currentSound = stored.sound;
  }

  get quality(): QualityPreference {
    return this.currentQuality;
  }

  get sound(): SoundPreferences {
    return this.currentSound;
  }

  setQuality(quality: QualityPreference): void {
    if (quality === this.currentQuality) {
      return;
    }
    this.currentQuality = quality;
    this.store();
    this.qualityChanged.emit();
  }

  /** Changes some sound settings and keeps the rest. */
  setSound(changes: Partial<SoundPreferences>): void {
    const next = changedSoundPreferences(this.currentSound, changes);
    const current = this.currentSound;
    if (next.soundOn === current.soundOn && next.effectsVolume === current.effectsVolume && next.ambienceVolume === current.ambienceVolume) {
      return;
    }
    this.currentSound = next;
    this.store();
    this.soundChanged.emit();
  }

  private store(): void {
    writeStoredPreferences({ quality: this.currentQuality, sound: this.currentSound });
  }
}

function readStoredPreferences(): StoredPreferences {
  let stored: unknown = null;
  try {
    const json = window.localStorage.getItem(preferencesStorageKey);
    stored = json === null ? null : JSON.parse(json);
  } catch {
    // Unreadable or unavailable storage: every setting takes its default.
  }
  const fields = typeof stored === 'object' && stored !== null ? (stored as { quality?: unknown; sound?: unknown }) : {};
  return {
    quality: isQualityPreference(fields.quality) ? fields.quality : 'automatic',
    sound: soundPreferencesFrom(fields.sound),
  };
}

function writeStoredPreferences(preferences: StoredPreferences): void {
  try {
    window.localStorage.setItem(preferencesStorageKey, JSON.stringify(preferences));
  } catch {
    // A setting that cannot be stored still applies until the page closes.
  }
}

function isQualityPreference(value: unknown): value is QualityPreference {
  return qualityPreferences.some((quality) => quality === value);
}
