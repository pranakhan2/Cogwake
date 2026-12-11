// Trains turning round: at the end of a branch, by the whole convoy at the
// end of an open line, and when the player sends a loop's trains the other
// way. A train turning round stays on exactly the track it stands on, with
// its rear as its new front, so turning round can never bring trains into
// contact.

import type { RailwaySettings } from '../../game-data/railway';
import type { RailwayLayout } from './railwayLayout';
import type { MainLineDirection, Railway, Train } from './railwayState';
import { nextTileFrom } from './routeChoice';
import { trainLengthTiles } from './trainPhysics';
import { frontTile, reversedTrail } from './trainTrail';
import { copyTile, sameTile, tileKey } from './tileSteps';

export function turnTrainRound(train: Train, settings: RailwaySettings): void {
  train.trail = reversedTrail(train.trail, trainLengthTiles(train.wagons.length, settings.trains));
  train.locomotiveAtFront = !train.locomotiveAtFront;
  train.holdReason = null;
}

/** True if the front of the train is on the main line (not out on a branch). */
export function isFrontOnMainLine(layout: RailwayLayout, train: Train): boolean {
  return layout.placeByKey.get(tileKey(frontTile(train.trail)))?.line === 'main';
}

/**
 * Turns round every train whose front is on the main line and reverses the
 * way trains run. A train halfway off a branch, its front already on the main
 * line, goes back up the branch and comes out again later; a train whose
 * front is out on a branch carries on with its trip.
 */
export function turnMainLineTrainsRound(railway: Railway, layout: RailwayLayout, settings: RailwaySettings): void {
  const reversed = railway.mainLineDirection === 'alongTileOrder' ? 'againstTileOrder' : 'alongTileOrder';
  for (const train of Object.values(railway.trains)) {
    if (!isFrontOnMainLine(layout, train)) {
      continue;
    }
    turnTrainRound(train, settings);
    if (train.branchTrip !== null) {
      const headsUpBranch = layout.placeByKey.get(tileKey(train.trail.tiles[0] ?? { column: -1, row: -1 }))?.line === 'branch';
      train.branchTrip.phase = headsUpBranch ? 'outbound' : 'returning';
    } else {
      keepOffBranchBehind(layout, train, reversed);
    }
  }
  railway.mainLineDirection = reversed;
}

/**
 * A train that had just come off a branch keeps the branch tile it left in
 * its trail; turned round with its front still in the junction, it would
 * head back up that branch without a trip. It heads along the main line
 * instead (the branch rule decides later trips).
 */
function keepOffBranchBehind(layout: RailwayLayout, train: Train, direction: MainLineDirection): void {
  const [heading, junction, behind] = train.trail.tiles;
  if (heading === undefined || junction === undefined || train.trail.frontProgressTiles > 0.5) {
    return;
  }
  const branch = layout.branchByJunctionKey.get(tileKey(junction));
  if (branch === undefined || !sameTile(branch.tiles[0]?.tile, heading)) {
    return;
  }
  const alongMainLine = nextTileFrom(layout, junction, behind ?? null, direction, () => false);
  if (alongMainLine !== null) {
    train.trail.tiles[0] = copyTile(alongMainLine);
  }
}
