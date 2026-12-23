// Which sound each world event makes, how loud, and whether it is heard
// where it happened or (for news like a settler arriving) close to the ear.

import type { SoundPlayer } from '../engine/SoundPlayer';
import type { WorldEvent, WorldEventKind } from '../listening/detectWorldEvents';
import type { Mix } from '../positioning/screenMix';
import type { SoundName } from '../soundCatalogue';

interface EventSound {
  readonly sound: SoundName;
  readonly level: number;
  /** Heard from where it happened on screen; otherwise played centrally at `level`. */
  readonly isPlaced: boolean;
}

export const worldEventSounds: Readonly<Record<WorldEventKind, EventSound>> = {
  trainDeparted: { sound: 'trainWhistle', level: 0.7, isPlaced: true },
  trainArrived: { sound: 'trainBrakeHiss', level: 0.8, isPlaced: true },
  trainLoaded: { sound: 'couplingClunk', level: 0.6, isPlaced: true },
  shipDeparted: { sound: 'shipHorn', level: 0.7, isPlaced: true },
  shipArrived: { sound: 'shipBell', level: 0.75, isPlaced: true },
  airshipDeparted: { sound: 'airshipHorn', level: 0.6, isPlaced: true },
  airshipArrived: { sound: 'shipBell', level: 0.6, isPlaced: true },
  cartLoaded: { sound: 'cartThud', level: 0.5, isPlaced: true },
  cartUnloaded: { sound: 'cartThud', level: 0.55, isPlaced: true },
  buildingFinished: { sound: 'buildingDone', level: 0.85, isPlaced: true },
  worksFinished: { sound: 'worksDone', level: 0.75, isPlaced: true },
  trackWoke: { sound: 'trackWakes', level: 0.9, isPlaced: true },
  ironPoured: { sound: 'smelterPour', level: 0.8, isPlaced: true },
  settlerArrived: { sound: 'settlerArrives', level: 1, isPlaced: false },
};

/**
 * A finished building is good news worth hearing even off screen or zoomed
 * out: it is never quieter than this.
 */
const quietestFinishedFlourish = 0.25;

export function playWorldEvent(player: SoundPlayer, event: WorldEvent, mixAt: (event: WorldEvent) => Mix): void {
  const rule = worldEventSounds[event.kind];
  if (!rule.isPlaced || event.position === null) {
    player.play(rule.sound, { gain: rule.level });
    return;
  }
  const mix = mixAt(event);
  const isFlourish = event.kind === 'buildingFinished' || event.kind === 'worksFinished' || event.kind === 'trackWoke';
  const gain = isFlourish ? Math.max(mix.gain, quietestFinishedFlourish) : mix.gain;
  player.play(rule.sound, { gain: gain * rule.level, pan: mix.pan, details: { heavy: event.kind === 'cartUnloaded' } });
}
