// The player's sound settings, stored with the other preferences: whether
// sound is on at all, and how loud effects, ambience and music are. Reading is
// forgiving: a missing or damaged value falls back to its default, so an old
// save of the preferences never silences the game or blasts it.

export interface SoundPreferences {
  readonly soundOn: boolean;
  /** Loudness of world and interface effects, from 0 (silent) to 1 (full). */
  readonly effectsVolume: number;
  /** Loudness of the sea, wind and birds, from 0 to 1. */
  readonly ambienceVolume: number;
  /** Loudness of the music on the title screens, from 0 to 1. */
  readonly musicVolume: number;
}

/** On, at a modest level: a relaxed game should start gently and never startle. */
export const defaultSoundPreferences: SoundPreferences = {
  soundOn: true,
  effectsVolume: 0.7,
  ambienceVolume: 0.5,
  musicVolume: 0.6,
};

/** The sound settings from whatever was stored, each value checked on its own. */
export function soundPreferencesFrom(stored: unknown): SoundPreferences {
  if (typeof stored !== 'object' || stored === null) {
    return defaultSoundPreferences;
  }
  const candidate = stored as { soundOn?: unknown; effectsVolume?: unknown; ambienceVolume?: unknown; musicVolume?: unknown };
  return {
    soundOn: typeof candidate.soundOn === 'boolean' ? candidate.soundOn : defaultSoundPreferences.soundOn,
    effectsVolume: volumeOr(candidate.effectsVolume, defaultSoundPreferences.effectsVolume),
    ambienceVolume: volumeOr(candidate.ambienceVolume, defaultSoundPreferences.ambienceVolume),
    musicVolume: volumeOr(candidate.musicVolume, defaultSoundPreferences.musicVolume),
  };
}

/** Applies a change, keeping every volume within 0 to 1. */
export function changedSoundPreferences(current: SoundPreferences, changes: Partial<SoundPreferences>): SoundPreferences {
  return soundPreferencesFrom({ ...current, ...changes });
}

function volumeOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}
