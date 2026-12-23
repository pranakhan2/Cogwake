// One dial of a clock on a wall: a pale face, a brass rim with a mark for
// each hour, and two hands that tick with the simulation.

import { Group, type BufferGeometry } from 'three';
import { TickingHand } from '../animation/TickingHand';
import type { Animator } from '../animation/Animator';
import { ModelAssembly } from '../assembly/ModelAssembly';
import { placed, type Vec3 } from '../assembly/placement';
import { palette } from '../materials';
import { createDiscGeometry, createRingGeometry, createRodGeometry } from './basicSolids';
import { createBevelledBoxGeometry } from './bevelledBox';
import { pointOnWall, turnTowards, type WallFacing } from './facing';

const dialRadius = 0.15;
const hourMarks = 12;
/** The long hand goes round in a minute, so it is seen to move; the short one in twelve. */
const longHandTicksPerTurn = 60;
const shortHandTicksPerTurn = longHandTicksPerTurn * hourMarks;
/** Ten past ten at rest, as clockmakers show their wares. */
const longHandRestRadians = -Math.PI / 3;
const shortHandRestRadians = Math.PI / 3 - Math.PI / 36;

/** The pale disc behind the marks and hands. */
export function createDialFace(centre: Vec3, facing: WallFacing): BufferGeometry {
  return placed(createDiscGeometry(dialRadius, 0.012, 24), { at: pointOnWall(centre, facing, 0, 0, 0.004), turn: turnTowards(facing) });
}

/** The brass rim and the hour marks. */
export function addDialMarks(tower: ModelAssembly, centre: Vec3, facing: WallFacing): void {
  const turn = turnTowards(facing);
  const at = (sideways: number, up: number, outwards: number) => pointOnWall(centre, facing, sideways, up, outwards);
  tower.add(placed(createRingGeometry(dialRadius, 0.016, 24), { at: at(0, 0, 0.01), turn }), palette.brass, 'metal');
  for (let mark = 0; mark < hourMarks; mark += 1) {
    const angle = (mark / hourMarks) * Math.PI * 2;
    const isQuarter = mark % 3 === 0;
    const outer = dialRadius * 0.88;
    const inner = dialRadius * (isQuarter ? 0.68 : 0.78);
    const markAt = (radius: number) => at(Math.sin(angle) * radius, Math.cos(angle) * radius, 0.013);
    tower.add(createRodGeometry(markAt(inner), markAt(outer), isQuarter ? 0.007 : 0.004, 4), palette.ironDark);
  }
}

/** The two hands, on mounts to be added to the model, and what turns them. */
export function createClockHands(centre: Vec3, facing: WallFacing): { mounts: Group[]; animators: Animator[] } {
  const longHand = createHand(centre, facing, dialRadius * 0.8, 0.012, 0.022, longHandRestRadians);
  const shortHand = createHand(centre, facing, dialRadius * 0.52, 0.018, 0.016, shortHandRestRadians);
  return {
    mounts: [longHand.mount, shortHand.mount],
    animators: [new TickingHand(longHand.hand, longHandTicksPerTurn), new TickingHand(shortHand.hand, shortHandTicksPerTurn)],
  };
}

/** A hand on a mount that faces its wall; the hand itself turns about the dial's centre. */
function createHand(centre: Vec3, facing: WallFacing, length: number, width: number, outwards: number, restRadians: number): { mount: Group; hand: Group } {
  const shape = new ModelAssembly({ seed: 402 });
  shape.add(placed(createBevelledBoxGeometry({ width, height: length + 0.03, depth: 0.006 }, 0.002), { at: [0, -0.03, 0] }), palette.ironDark);
  shape.add(placed(createDiscGeometry(0.016, 0.01, 10), { at: [0, 0, 0] }), palette.brass, 'metal');
  const hand = shape.buildGroup('clock hand');
  hand.rotation.z = restRadians;
  const mount = new Group();
  mount.name = 'clock hand mount';
  mount.position.set(...pointOnWall(centre, facing, 0, 0, outwards));
  mount.rotation.set(...turnTowards(facing));
  mount.add(hand);
  return { mount, hand };
}
