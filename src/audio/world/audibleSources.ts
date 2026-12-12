// Picks which busy things are heard: for each kind, the few that would be
// loudest from where the camera is, and only those loud enough to matter.
// Pure: the loudness of a place comes from the caller.

import type { Activity, ActivityKind } from '../listening/worldActivity';
import type { Mix } from '../positioning/screenMix';

export interface AudibleSource {
  readonly activity: Activity;
  readonly mix: Mix;
}

/** Quieter than this, a source would only muddy the mix. */
export const quietestHeardGain = 0.04;

export function selectAudibleSources(
  activities: readonly Activity[],
  mixAt: (activity: Activity) => Mix,
  loudestHeard: Readonly<Record<ActivityKind, number>>,
): AudibleSource[] {
  const byKind = new Map<ActivityKind, AudibleSource[]>();
  for (const activity of activities) {
    const mix = mixAt(activity);
    if (mix.gain < quietestHeardGain) {
      continue;
    }
    const sources = byKind.get(activity.kind) ?? [];
    sources.push({ activity, mix });
    byKind.set(activity.kind, sources);
  }
  const heard: AudibleSource[] = [];
  for (const [kind, sources] of byKind) {
    sources.sort((first, second) => second.mix.gain - first.mix.gain);
    heard.push(...sources.slice(0, loudestHeard[kind]));
  }
  return heard;
}
