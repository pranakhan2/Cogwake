// The time a reference train takes round the shortest circuit through a
// plan's new track, for the preview: the new pieces, then the quickest way
// back along existing track to where they leave it.

import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import { tileKey } from '../railway/tileSteps';
import type { PlannedPiece } from './circuitPlan';
import type { LoopTrackTile } from './loopRailwayState';
import { stepSecondsBetween, travelSeconds } from './networkTravel';
import { networkOfTrack } from './trackNetwork';

export function secondsRoundCircuit(trackWithPlan: Readonly<Record<string, LoopTrackTile>>, pieces: readonly PlannedPiece[], settings: LoopRailwaySettings): number | null {
  const network = networkOfTrack(trackWithPlan);
  const first = pieces[0] === undefined ? undefined : network.indexByKey.get(tileKey(pieces[0].tile));
  const comesFrom = first === undefined ? undefined : network.entries[first]?.[0];
  if (first === undefined || comesFrom === undefined) {
    return null;
  }
  const fromFirst = travelSeconds(network, first, 'forwards', settings);
  const total = (fromFirst[comesFrom] ?? Number.POSITIVE_INFINITY) + stepSecondsBetween(network, comesFrom, first, settings);
  return Number.isFinite(total) ? total : null;
}
