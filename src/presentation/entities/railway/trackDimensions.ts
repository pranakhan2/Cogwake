// Sizes and colours of the drawn railway, shared by the track, its bridges,
// stations and the trains that ride on it. Heights are above the formation
// (the graded ground the ballast lies on; see railRuns).

import { Color } from 'three';
import { railwayWheelGauge } from '../../models';

/** Trains ride with their origin on the rail top. */
export const railTopAboveFormation = 0.085;
export const ballastTopAboveFormation = 0.03;
export const sleeperTopAboveFormation = 0.055;
/** The ballast's foot is buried a little so no gap shows where the ground dips. */
export const ballastFootBelowGround = 0.05;
export const ballastTopWidth = 0.34;
export const ballastFootWidth = 0.56;
export const sleeperLength = 0.4;
export const sleeperWidth = 0.065;
export const sleeperSpacingTiles = 0.17;
/** The rails sit under the trains' wheels. */
export const railGauge = railwayWheelGauge;
export const railWidth = 0.028;
export const railHeight = 0.032;

/** Ground under track is graded fully this far either side of the rails, then eased back over the shoulder. */
export const formationCoreHalfWidthTiles = 0.3;
export const formationShoulderWidthTiles = 0.4;

export const trackColours = {
  ballast: new Color('#8d8576'),
  ballastShade: new Color('#6f6759'),
  freshEarth: new Color('#7a5a3a'),
  sleeper: new Color('#7a5232'),
  sleeperDark: new Color('#5e3b22'),
  rail: new Color('#5d636b'),
  railPolished: new Color('#9aa0a6'),
  girder: new Color('#3d434b'),
  girderLight: new Color('#565d66'),
  stone: new Color('#a39a88'),
  stoneDark: new Color('#7d7567'),
  deck: new Color('#6e4a2c'),
  deckLight: new Color('#9a6c44'),
  brass: new Color('#c8a04a'),
  signalRed: new Color('#b0412c'),
  cream: new Color('#f1e4c6'),
  copper: new Color('#b5653a'),
  patina: new Color('#4fa39a'),
  surveyFlag: new Color('#d8572e'),
} as const;
