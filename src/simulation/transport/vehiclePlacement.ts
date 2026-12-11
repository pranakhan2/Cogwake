// Where to draw trains and ships, for the presentation. Read-only.
//
// A train is drawn as a locomotive followed by wagons strung out behind it
// along the track, each on the route at its own distance and facing along the
// track at that point. Positions are held at the ends of the route, so at an
// end stop the wagons close up onto the station tile and string out again as
// the train pulls away. While a vehicle stands still it faces the way it will
// leave. Headings are map directions (see MapHeading).

import type { GameState } from '../GameState';
import { trainRouteTiles, placementAlongPath, headingForTravel, type RoutePlacement } from './trainRoute';
import type { SeaRoute, TrainLine } from './transportState';

/**
 * The locomotive's placement first, then each wagon's, `spacingTiles` apart
 * behind it along the track. `atDistanceTiles` lets the presentation pass a
 * distance blended between ticks; it defaults to the train's latest distance.
 */
export function trainCarPlacements(
  state: GameState,
  line: TrainLine,
  wagonCount: number,
  spacingTiles: number,
  atDistanceTiles: number = line.train.distanceAlongRouteTiles,
): RoutePlacement[] {
  const routeTiles = trainRouteTiles(state, line);
  const travelsTowardsStart = line.train.travelDirection === 'towardsFirstStop';
  const behind = travelsTowardsStart ? 1 : -1;
  const placements: RoutePlacement[] = [];
  for (let carIndex = 0; carIndex <= wagonCount; carIndex += 1) {
    const along = placementAlongPath(routeTiles, atDistanceTiles + behind * carIndex * spacingTiles);
    placements.push({ position: along.position, heading: headingForTravel(along.heading, travelsTowardsStart) });
  }
  return placements;
}

export function shipPlacement(
  seaRoute: SeaRoute,
  atDistanceTiles: number = seaRoute.ship.distanceAlongPathTiles,
): RoutePlacement {
  const along = placementAlongPath(seaRoute.waterPath, atDistanceTiles);
  const travelsTowardsStart = seaRoute.ship.travelDirection === 'return';
  return { position: along.position, heading: headingForTravel(along.heading, travelsTowardsStart) };
}
