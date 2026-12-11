// Checks that a railway is in a valid state: every train stands on track
// that runs on from tile to tile, no two trains touch the same tile, at most
// one train is on or bound for each branch, and a train out on a branch is on
// a branch trip. Tests run this after every tick; integration can run it on
// loading a save.

import type { RailwaySettings } from '../../game-data/railway';
import { describeLayout } from './railwayLayout';
import type { Railway, TrainId } from './railwayState';
import { isTrailOnTrack } from './trackChangeRecovery';
import { trainLengthTiles } from './trainPhysics';
import { touchedTiles } from './trainTrail';
import { tileKey } from './tileSteps';

export type RailwayProblem =
  | { readonly kind: 'trainOffTrack'; readonly trainId: TrainId }
  | { readonly kind: 'trainsTouch'; readonly trainIds: readonly [TrainId, TrainId]; readonly tileKey: string }
  | { readonly kind: 'branchShared'; readonly branchId: string }
  | { readonly kind: 'onBranchWithoutTrip'; readonly trainId: TrainId };

export function findRailwayProblems(railway: Railway, settings: RailwaySettings): RailwayProblem[] {
  const layout = describeLayout(railway);
  const problems: RailwayProblem[] = [];
  const toucherByTile = new Map<string, TrainId>();
  const tripsByBranch = new Map<string, number>();
  for (const train of Object.values(railway.trains)) {
    if (!isTrailOnTrack(layout, train)) {
      problems.push({ kind: 'trainOffTrack', trainId: train.id });
    }
    const touched = touchedTiles(train.trail, trainLengthTiles(train.wagons.length, settings.trains));
    for (const tile of touched) {
      const other = toucherByTile.get(tileKey(tile));
      if (other !== undefined) {
        problems.push({ kind: 'trainsTouch', trainIds: [other, train.id], tileKey: tileKey(tile) });
      }
      toucherByTile.set(tileKey(tile), train.id);
    }
    if (train.branchTrip !== null) {
      tripsByBranch.set(train.branchTrip.branchId, (tripsByBranch.get(train.branchTrip.branchId) ?? 0) + 1);
    } else if (touched.some((tile) => layout.placeByKey.get(tileKey(tile))?.line === 'branch')) {
      problems.push({ kind: 'onBranchWithoutTrip', trainId: train.id });
    }
  }
  for (const [branchId, trips] of tripsByBranch) {
    if (trips > 1) {
      problems.push({ kind: 'branchShared', branchId });
    }
  }
  return problems;
}
