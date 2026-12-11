// Seeded, repeatable noise for everything the world draws "naturally":
// coastline wobble, terrain relief, colour variation and scenery scatter.
// The same game seed always gives the same look, so a reloaded game does not
// reshuffle its trees. Presentation only; the simulation never sees these.

/** A whole number hashed from a seed and up to three integers, spread over 32 bits. */
export function hashIntegers(seed: number, first: number, second = 0, third = 0): number {
  let hash = (seed ^ 0x9e3779b9) >>> 0;
  for (const value of [first, second, third]) {
    hash = Math.imul(hash ^ (value | 0), 0x85ebca6b);
    hash ^= hash >>> 13;
    hash = Math.imul(hash, 0xc2b2ae35);
    hash ^= hash >>> 16;
  }
  return hash >>> 0;
}

/** A fraction in [0, 1) that depends only on the seed and the integers. */
export function hashToFraction(seed: number, first: number, second = 0, third = 0): number {
  const largestUnsigned32Plus1 = 4294967296;
  return hashIntegers(seed, first, second, third) / largestUnsigned32Plus1;
}

/** Hermite easing between lattice points, so noise has no visible creases. */
function smoothBlend(fraction: number): number {
  return fraction * fraction * (3 - 2 * fraction);
}

/** Smooth value noise in [-1, 1]: random heights on a unit lattice, blended smoothly between. */
export function valueNoise(seed: number, x: number, z: number): number {
  const cellX = Math.floor(x);
  const cellZ = Math.floor(z);
  const blendX = smoothBlend(x - cellX);
  const blendZ = smoothBlend(z - cellZ);
  const corner = (offsetX: number, offsetZ: number) => hashToFraction(seed, cellX + offsetX, cellZ + offsetZ) * 2 - 1;
  const north = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * blendX;
  const south = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * blendX;
  return north + (south - north) * blendZ;
}

/**
 * Several octaves of value noise, each twice as fine and half as strong as the
 * one before: broad shapes with smaller detail on top. Result roughly in [-1, 1].
 */
export function layeredNoise(seed: number, x: number, z: number, featureSizeTiles: number, octaves = 3): number {
  let total = 0;
  let strength = 1;
  let totalStrength = 0;
  let frequency = 1 / featureSizeTiles;
  for (let octave = 0; octave < octaves; octave += 1) {
    total += valueNoise(seed + octave * 7919, x * frequency, z * frequency) * strength;
    totalStrength += strength;
    strength *= 0.5;
    frequency *= 2;
  }
  return total / totalStrength;
}

/** Sharp-crested noise in [0, 1] for craggy rock: valleys are soft, ridges are pointed. */
export function ridgedNoise(seed: number, x: number, z: number, featureSizeTiles: number): number {
  return 1 - Math.abs(layeredNoise(seed, x, z, featureSizeTiles, 3));
}

export function smoothStep(edgeLow: number, edgeHigh: number, value: number): number {
  const fraction = Math.min(Math.max((value - edgeLow) / (edgeHigh - edgeLow), 0), 1);
  return fraction * fraction * (3 - 2 * fraction);
}
