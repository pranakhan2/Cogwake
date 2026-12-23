// The continuous sounds of busy things: the roll of the nearest running
// train, the rumble of the nearest cart, the roar of a working smelter's
// furnace, the water round a ship under way and an airship's engine. One bed each, following the
// loudest source of its kind; silent (and released) when there is none.

import type { AudioGraph } from '../engine/AudioGraph';
import { ContinuousBed } from '../engine/ContinuousBed';
import type { ActivityKind } from '../listening/worldActivity';
import type { BedName } from '../recipes/bedRecipes';
import type { NoiseBank } from '../synthesis/noiseBank';
import type { AudibleSource } from './audibleSources';

interface BedForActivity {
  readonly kind: ActivityKind;
  readonly bed: BedName;
  /** Loudness of the bed relative to the source's own strokes. */
  readonly level: number;
}

const bedsForActivities: readonly BedForActivity[] = [
  { kind: 'train', bed: 'trainRolling', level: 0.55 },
  { kind: 'cart', bed: 'cartRumble', level: 0.35 },
  { kind: 'smelter', bed: 'furnaceRoar', level: 0.6 },
  { kind: 'ship', bed: 'shipWater', level: 0.6 },
  { kind: 'airship', bed: 'airshipHum', level: 0.5 },
];

export class ActivityBeds {
  private readonly beds: readonly { readonly rule: BedForActivity; readonly bed: ContinuousBed }[];

  constructor(graph: AudioGraph, noise: NoiseBank) {
    this.beds = bedsForActivities.map((rule) => ({ rule, bed: new ContinuousBed(rule.bed, graph, 'world', noise) }));
  }

  advance(heard: readonly AudibleSource[]): void {
    for (const { rule, bed } of this.beds) {
      let loudest: AudibleSource | null = null;
      for (const source of heard) {
        if (source.activity.kind === rule.kind && (loudest === null || source.mix.gain > loudest.mix.gain)) {
          loudest = source;
        }
      }
      // A train's roll grows with its speed; everything else is either working or not.
      const strength = loudest === null ? 0 : loudest.mix.gain * loudest.activity.intensity * rule.level;
      bed.set(strength, loudest?.mix.pan ?? 0);
    }
  }

  /** The beds running now, for the debug window. */
  running(): readonly ContinuousBed[] {
    return this.beds.map(({ bed }) => bed).filter((bed) => bed.isRunning);
  }

  stopAll(): void {
    this.beds.forEach(({ bed }) => bed.stop());
  }
}
