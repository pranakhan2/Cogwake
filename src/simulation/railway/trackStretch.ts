// Drag-to-erase for track: the stretch of track between two tiles the player
// marks, as the removal rules would take it up (planTrackRemoval), with its
// refund. The stretch follows the rails, the shorter way round on a loop.
// If the two tiles are not joined by track, the tiles marked are planned as
// they are, so the answer names the tile at fault.

import type { RailwaySettings } from '../../game-data/railway';
import { stretchBetween } from '../routing/stretchBetween';
import type { TileCoordinate } from '../world/worldState';
import { describeLayout, trackNeighbours } from './railwayLayout';
import type { Railway } from './railwayState';
import { planTrackRemoval, type TrackRemovalPlan } from './trackRemoval';

export function trackStretchBetween(railway: Railway, from: TileCoordinate, to: TileCoordinate, settings: RailwaySettings): TrackRemovalPlan {
  const layout = describeLayout(railway);
  const stretch = stretchBetween(from, to, (tile) => trackNeighbours(layout, tile));
  return planTrackRemoval(railway, stretch ?? [from, to], settings);
}
