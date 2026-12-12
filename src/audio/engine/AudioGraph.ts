// The fixed mixing graph every sound plays through:
//
//   world bus ─────┐
//   interface bus ─┼─> mix ─┬──────────────> limiter ─> master ─> speakers
//   ambience bus ──┘        └─> room ─> wet ┘   (then a highpass against rumble)
//
// Each bus has its own volume (the player's effects and ambience sliders);
// the room adds a little generated space; a gentle compressor keeps busy
// moments from getting loud; the master fades everything in, out or to mute.
// Works on any BaseAudioContext, so the audio preview renders through it too.

import type { BusName } from '../soundCatalogue';
import { createRoomImpulse } from './roomImpulse';

/** The overall level with every slider at full: modest, leaving headroom so nothing ever clips. */
const masterLevel = 0.7;
/** How much of the mix goes through the room; small, so sounds stay clear. */
const roomSendLevel = 0.16;
/** Interface sounds are close to the ear and need no room; this keeps them dry. */
const interfaceRoomShare = 0.25;
/** Volume changes glide over this long, so moving a slider never clicks. */
const volumeGlideSeconds = 0.08;
/** Below this nothing is heard on a phone or tablet speaker, and it would only waste headroom. */
const lowestUsefulHertz = 45;
/** Mute and unmute fade over this long; the context may be suspended once a mute has faded. */
export const muteFadeSeconds = 0.25;

export interface BusVolumes {
  readonly effects: number;
  readonly ambience: number;
}

export class AudioGraph {
  readonly buses: Readonly<Record<BusName, GainNode>>;
  private readonly master: GainNode;
  private muted = false;

  constructor(readonly context: BaseAudioContext) {
    this.master = context.createGain();
    this.master.gain.value = masterLevel;
    this.master.connect(context.destination);

    const limiter = context.createDynamicsCompressor();
    // A soft, slow-acting compressor: it evens out a busy station without pumping.
    limiter.threshold.value = -18;
    limiter.knee.value = 12;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.01;
    limiter.release.value = 0.3;
    // Tiny speakers cannot play deep bass anyway; taking it out keeps the limiter from pumping on it.
    const rumbleFilter = context.createBiquadFilter();
    rumbleFilter.type = 'highpass';
    rumbleFilter.frequency.value = lowestUsefulHertz;
    limiter.connect(rumbleFilter);
    rumbleFilter.connect(this.master);

    const room = context.createConvolver();
    room.buffer = createRoomImpulse(context);
    const wet = context.createGain();
    wet.gain.value = roomSendLevel;
    room.connect(wet);
    wet.connect(limiter);

    const createBus = (roomShare: number): GainNode => {
      const bus = context.createGain();
      bus.connect(limiter);
      const send = context.createGain();
      send.gain.value = roomShare;
      bus.connect(send);
      send.connect(room);
      return bus;
    };
    this.buses = { world: createBus(1), interface: createBus(interfaceRoomShare), ambience: createBus(1) };
  }

  setVolumes(volumes: BusVolumes): void {
    const now = this.context.currentTime;
    this.buses.world.gain.setTargetAtTime(volumes.effects, now, volumeGlideSeconds);
    this.buses.interface.gain.setTargetAtTime(volumes.effects, now, volumeGlideSeconds);
    this.buses.ambience.gain.setTargetAtTime(volumes.ambience, now, volumeGlideSeconds);
  }

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(muted ? 0 : masterLevel, now + muteFadeSeconds);
  }
}
