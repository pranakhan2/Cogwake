// A generated impulse response for the convolver that gives every sound a
// little space around it: a short, dark, decaying tail of stereo noise, like
// sound carrying over open water between low hills. No recorded room is
// needed, so nothing is downloaded.

/** Long enough to soften and place sounds, short enough to stay out of the way. */
const roomTailSeconds = 1.6;
/** How quickly the tail dies away; larger is shorter. */
const roomDecayRate = 3.2;
/** The tail darkens as it decays, as air and soft ground swallow the highs. */
const roomDarkeningPerSample = 0.25;
/** Early silence before the tail, so the dry sound stays crisp in front. */
const roomPredelaySeconds = 0.018;

export function createRoomImpulse(context: BaseAudioContext): AudioBuffer {
  const length = Math.round(context.sampleRate * roomTailSeconds);
  const predelay = Math.round(context.sampleRate * roomPredelaySeconds);
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
    const samples = impulse.getChannelData(channel);
    let darkened = 0;
    for (let index = predelay; index < length; index += 1) {
      const progress = index / length;
      const white = Math.random() * 2 - 1;
      // A one-pole lowpass whose smoothing grows along the tail.
      const smoothing = Math.min(0.95, roomDarkeningPerSample + progress * 0.7);
      darkened = darkened * smoothing + white * (1 - smoothing);
      samples[index] = darkened * Math.pow(1 - progress, roomDecayRate);
    }
  }
  return impulse;
}
