// Where each builder on a site stands and what they do there. The first
// hammers at the front of the building, the second carries planks from the
// pile to the foot of the ladder and back, the third works up on the
// highest deck the scaffolding has reached, and any others hammer round the
// sides. Places are in the site's own space (see ScaffoldFrame), so they
// turn with the building.

import type { ArmWork } from '../../models';
import type { ScaffoldFrame } from '../../models/construction/scaffoldFrame';

export interface BuilderStation {
  /** Where to stand, in the site's own space. */
  x: number;
  z: number;
  /** Height of the deck stood on above the site's base; 0 on the ground. */
  deckHeight: number;
  /** Which way to face while standing, in the site's own space (see yawFacing). */
  facingX: number;
  facingZ: number;
  /** Carriers face the way they walk instead. */
  facesWalkingDirection: boolean;
  armWork: ArmWork;
  /** True in the moment a carried load is set down. */
  hasJustSetDownLoad: boolean;
}

type CrewRole = 'hammeringAtFront' | 'carrying' | 'hammeringOnDeck' | 'hammeringAtRight' | 'hammeringAtLeft';
const crewRoles: readonly CrewRole[] = ['hammeringAtFront', 'carrying', 'hammeringOnDeck', 'hammeringAtRight', 'carrying', 'hammeringAtLeft'];

/** Builders stand this far out from the scaffold poles. */
const standOffTiles = 0.06;
const carryingSpeedTilesPerSecond = 0.22;
/** A carrier pauses this long at each end of the round: picking up, setting down. */
const pauseAtEachEndSeconds = 0.7;
/** Someone on a deck keeps below the top of the scaffolding as it rises. */
const headroomOnDeckTiles = 0.04;

export function createBuilderStation(): BuilderStation {
  return { x: 0, z: 0, deckHeight: 0, facingX: 0, facingZ: -1, facesWalkingDirection: false, armWork: 'none', hasJustSetDownLoad: false };
}

/**
 * Fills `station` for the builder at `crewIndex` among those on site now.
 * `scaffoldHeight` is how high the scaffolding stands; `secondsOnSite` drives the carrying round.
 */
export function chooseBuilderStation(
  station: BuilderStation,
  frame: ScaffoldFrame,
  crewIndex: number,
  scaffoldHeight: number,
  secondsOnSite: number,
  previousSecondsOnSite: number,
): void {
  const role = crewRoles[crewIndex % crewRoles.length] ?? 'hammeringAtFront';
  const middleX = (frame.left + frame.right) / 2;
  const middleZ = (frame.back + frame.front) / 2;
  const width = frame.right - frame.left;
  station.deckHeight = 0;
  station.facesWalkingDirection = false;
  station.hasJustSetDownLoad = false;
  station.armWork = 'hammering';
  // Extra builders beyond one full crew spread a little along their side.
  const spread = Math.floor(crewIndex / crewRoles.length) * 0.12;
  switch (role) {
    case 'hammeringAtFront':
      standFacing(station, frame.left + width * 0.32 + spread, frame.front + standOffTiles, 0, -1);
      return;
    case 'hammeringAtRight':
      standFacing(station, frame.right + standOffTiles, middleZ - 0.05 - spread, -1, 0);
      return;
    case 'hammeringAtLeft':
      standFacing(station, frame.left - standOffTiles, middleZ + 0.08 - spread, 1, 0);
      return;
    case 'hammeringOnDeck':
      standOnHighestDeck(station, frame, scaffoldHeight, middleX + width * 0.18 - spread);
      return;
    case 'carrying':
      walkCarryingRound(station, frame, secondsOnSite + crewIndex * 1.3, previousSecondsOnSite + crewIndex * 1.3);
      return;
  }
}

function standFacing(station: BuilderStation, x: number, z: number, facingX: number, facingZ: number): void {
  station.x = x;
  station.z = z;
  station.facingX = facingX;
  station.facingZ = facingZ;
}

/** Up on the front deck, as high as the scaffolding has risen; on the ground in front until the first deck is up. */
function standOnHighestDeck(station: BuilderStation, frame: ScaffoldFrame, scaffoldHeight: number, x: number): void {
  let deckHeight = 0;
  for (const height of frame.deckHeights) {
    if (height <= scaffoldHeight - headroomOnDeckTiles) {
      deckHeight = height;
    }
  }
  station.deckHeight = deckHeight;
  standFacing(station, x, deckHeight > 0 ? frame.front : frame.front + standOffTiles, 0, -1);
}

/** From in front of the material piles to the foot of the ladder with a plank, and back empty-handed. */
function walkCarryingRound(station: BuilderStation, frame: ScaffoldFrame, seconds: number, previousSeconds: number): void {
  const pileX = frame.right - 0.1;
  const pileZ = frame.front + 0.15;
  const ladderX = frame.left + 0.02;
  const ladderZ = frame.front + 0.1;
  const walkSeconds = Math.hypot(pileX - ladderX, pileZ - ladderZ) / carryingSpeedTilesPerSecond;
  const roundSeconds = 2 * (walkSeconds + pauseAtEachEndSeconds);
  const timeInRound = seconds % roundSeconds;
  const setDownAt = walkSeconds;
  station.facesWalkingDirection = true;
  station.hasJustSetDownLoad = timeInRound >= setDownAt && previousSeconds % roundSeconds < setDownAt;
  let towardsLadder: number;
  if (timeInRound < walkSeconds) {
    towardsLadder = timeInRound / walkSeconds;
    station.armWork = 'carrying';
  } else if (timeInRound < walkSeconds + pauseAtEachEndSeconds) {
    towardsLadder = 1;
    station.armWork = 'none';
  } else if (timeInRound < 2 * walkSeconds + pauseAtEachEndSeconds) {
    towardsLadder = 1 - (timeInRound - walkSeconds - pauseAtEachEndSeconds) / walkSeconds;
    station.armWork = 'none';
  } else {
    towardsLadder = 0;
    station.armWork = 'carrying';
  }
  station.x = pileX + (ladderX - pileX) * towardsLadder;
  station.z = pileZ + (ladderZ - pileZ) * towardsLadder;
  station.facingX = pileX - ladderX;
  station.facingZ = 0;
}
