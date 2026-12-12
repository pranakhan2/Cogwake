// Turns rendered samples into a small WAV file for the audio preview page:
// mixed down to mono and halved in sample rate, 16-bit, which keeps forty
// sounds to a few megabytes while staying faithful enough to judge by ear.

const bytesPerSample = 2;
const headerBytes = 44;
const largestSixteenBitValue = 0x7fff;

/** Mono at half the rate: each output sample averages two neighbouring samples of every channel. */
export function mixDownAtHalfRate(channels: readonly Float32Array[]): Float32Array {
  const inputLength = channels[0]?.length ?? 0;
  const mixed = new Float32Array(Math.floor(inputLength / 2));
  for (let index = 0; index < mixed.length; index += 1) {
    let total = 0;
    for (const samples of channels) {
      total += (samples[index * 2] ?? 0) + (samples[index * 2 + 1] ?? 0);
    }
    mixed[index] = total / (2 * channels.length);
  }
  return mixed;
}

/** A mono 16-bit PCM WAV file of the samples. */
export function encodeMonoWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const dataBytes = samples.length * bytesPerSample;
  const bytes = new Uint8Array(headerBytes + dataBytes);
  const view = new DataView(bytes.buffer);
  const writeText = (offset: number, text: string) => [...text].forEach((character, index) => view.setUint8(offset + index, character.charCodeAt(0)));
  writeText(0, 'RIFF');
  view.setUint32(4, headerBytes - 8 + dataBytes, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true); // Size of the format chunk.
  view.setUint16(20, 1, true); // PCM.
  view.setUint16(22, 1, true); // One channel.
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true); // Bytes per second.
  view.setUint16(32, bytesPerSample, true); // Bytes per frame.
  view.setUint16(34, bytesPerSample * 8, true); // Bits per sample.
  writeText(36, 'data');
  view.setUint32(40, dataBytes, true);
  samples.forEach((sample, index) => {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(headerBytes + index * bytesPerSample, Math.round(clamped * largestSixteenBitValue), true);
  });
  return bytes;
}
