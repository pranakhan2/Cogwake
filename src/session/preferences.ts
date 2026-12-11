// The player's settings that outlive a single game, kept in localStorage
// beside the autosave: for now, the graphics quality the world is drawn at.

import { Signal } from './Signal';

/**
 * 'automatic' lets the world view choose a tier for the device; the others
 * force one. The world view maps each to its own quality tiers.
 */
export const qualityPreferences = ['automatic', 'low', 'medium', 'high'] as const;
export type QualityPreference = (typeof qualityPreferences)[number];

const preferencesStorageKey = 'cogwake.preferences';

interface StoredPreferences {
  readonly quality: QualityPreference;
}

export class Preferences {
  /** Emitted after the quality preference changes; read `quality` for the new value. */
  readonly qualityChanged = new Signal();

  private currentQuality: QualityPreference;

  constructor() {
    this.currentQuality = readStoredPreferences().quality;
  }

  get quality(): QualityPreference {
    return this.currentQuality;
  }

  setQuality(quality: QualityPreference): void {
    if (quality === this.currentQuality) {
      return;
    }
    this.currentQuality = quality;
    writeStoredPreferences({ quality });
    this.qualityChanged.emit();
  }
}

function readStoredPreferences(): StoredPreferences {
  const defaults: StoredPreferences = { quality: 'automatic' };
  try {
    const json = window.localStorage.getItem(preferencesStorageKey);
    const stored: unknown = json === null ? null : JSON.parse(json);
    const quality = typeof stored === 'object' && stored !== null ? (stored as { quality?: unknown }).quality : null;
    return isQualityPreference(quality) ? { quality } : defaults;
  } catch {
    return defaults;
  }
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
