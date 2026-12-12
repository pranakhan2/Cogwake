// The player's settings that outlive a single game, kept in localStorage
// beside the autosave: the graphics quality the world is drawn at, the
// sound settings (see soundPreferences), and whether to reduce motion.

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
  /** The player's own choice; the device's reduced-motion setting is honoured as well (see `reducesMotion`). */
  readonly reduceMotion: boolean;
}

export class Preferences {
  /** Emitted after the quality preference changes; read `quality` for the new value. */
  readonly qualityChanged = new Signal();
  /** Emitted after any sound setting changes; read `sound` for the new values. */
  readonly soundChanged = new Signal();
  /** Emitted after the reduce-motion choice changes; read `reducesMotion` for the result. */
  readonly motionChanged = new Signal();

  private currentQuality: QualityPreference;
  private currentSound: SoundPreferences;
  private currentReduceMotion: boolean;

  constructor() {
    const stored = readStoredPreferences();
    this.currentQuality = stored.quality;
    this.currentSound = stored.sound;
    this.currentReduceMotion = stored.reduceMotion;
  }

  get quality(): QualityPreference {
    return this.currentQuality;
  }

  get sound(): SoundPreferences {
    return this.currentSound;
  }

  /** True when the player asked for less motion here. */
  get reduceMotion(): boolean {
    return this.currentReduceMotion;
  }

  /** True when motion should be calmed: the player asked for it here, or the device asks for it. */
  get reducesMotion(): boolean {
    return this.currentReduceMotion || deviceAsksForReducedMotion();
  }

  setReduceMotion(reduceMotion: boolean): void {
    if (reduceMotion === this.currentReduceMotion) {
      return;
    }
    this.currentReduceMotion = reduceMotion;
    this.store();
    this.motionChanged.emit();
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
    const unchanged = (Object.keys(next) as (keyof SoundPreferences)[]).every((setting) => next[setting] === current[setting]);
    if (unchanged) {
      return;
    }
    this.currentSound = next;
    this.store();
    this.soundChanged.emit();
  }

  private store(): void {
    writeStoredPreferences({ quality: this.currentQuality, sound: this.currentSound, reduceMotion: this.currentReduceMotion });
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
  const fields = typeof stored === 'object' && stored !== null ? (stored as { quality?: unknown; sound?: unknown; reduceMotion?: unknown }) : {};
  return {
    quality: isQualityPreference(fields.quality) ? fields.quality : 'automatic',
    sound: soundPreferencesFrom(fields.sound),
    reduceMotion: fields.reduceMotion === true,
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

function deviceAsksForReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
