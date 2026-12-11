// The time-of-day mood shared by the sky, the haze, the sun, the ambient
// light and the water, so they always agree: a low, warm late-afternoon sun
// in a soft blue sky that fades to a warm haze at the horizon.

import { Color, Vector3 } from 'three';

/** Degrees above the horizon: warm and slanting, but high enough to keep shadows short. */
const sunElevationDegrees = 50;
/** Compass angle the sunlight comes from; from behind-left of the default view. */
const sunAzimuthDegrees = -130;

function directionFromAngles(elevationDegrees: number, azimuthDegrees: number): Vector3 {
  const elevation = (elevationDegrees * Math.PI) / 180;
  const azimuth = (azimuthDegrees * Math.PI) / 180;
  return new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth)).normalize();
}

export const atmosphere = {
  /** Unit vector pointing from the ground towards the sun. */
  towardsSun: directionFromAngles(sunElevationDegrees, sunAzimuthDegrees),
  sunColour: new Color('#ffe0b0'),
  sunIntensity: 2.6,
  skyZenithColour: new Color('#7aa8d0'),
  skyHorizonColour: new Color('#e9dcc4'),
  /** Light bounced up from sunlit ground, for the hemisphere light. */
  groundBounceColour: new Color('#8a7a5a'),
  /** Lowered from what the hemisphere alone would need, because the sky reflections add light too. */
  ambientSkyIntensity: 0.9,
  /** Strength of the sky environment map: enough for brass and copper to shine, little enough to keep the ground's mood. */
  skyReflectionIntensity: 0.45,
  /** How much of the sunlight a shadow takes away: 1 would be full shadow. */
  shadowStrength: 0.7,
  /** The distance haze uses the horizon colour so the sea melts into the sky. */
  hazeColour: new Color('#dcd6c6'),
  waterShallowColour: new Color('#45b3a8'),
  waterDeepColour: new Color('#1f5f6b'),
  foamColour: new Color('#f6f1e2'),
};
