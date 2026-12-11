// Where to draw each car of a train, for the 3D world. Read-only.
//
// Follows the conventions of transport/vehiclePlacement: the locomotive's
// placement first, then each wagon's in order behind it, each car centred
// carSpacingTiles from the next along the rails and facing the way the train
// travels (a vehicle standing still faces the way it will leave). Here the
// cars follow the curves of the track (trackCurves) and carry the height of
// the rails, in levels, interpolated between tile centres; multiply by
// levelHeightWorldUnits for world height. After turning round a train runs
// with its locomotive pushing at the back, so the locomotive is then the last
// car along the track, though still listed first.
//
// `tilesBack` places the train as it stood that many tiles earlier along its
// trail; the 3D world passes the distance between the odometer it last drew
// and the latest one, to blend smoothly between ticks.

import type { RailwaySettings } from '../../game-data/railway';
import type { TileCoordinate, WorldPosition } from '../world/worldState';
import { type RailwayLayout, trackNeighbours } from './railwayLayout';
import type { Train } from './railwayState';
import { railPointInTile } from './trackCurves';
import { tilesBehindFront } from './trainTrail';
import { areInStraightLine, sameTile, tileKey } from './tileSteps';

export interface CarPlacement {
  readonly position: WorldPosition;
  /** Unit vector on the map in the direction of travel. */
  readonly heading: { readonly column: number; readonly row: number };
  /** Height of the rails under the car's centre, in levels. */
  readonly heightLevel: number;
  readonly isLocomotive: boolean;
}

export function trainCarPlacements(layout: RailwayLayout, train: Train, settings: RailwaySettings, tilesBack = 0): CarPlacement[] {
  const carCount = train.wagons.length + 1;
  const spacing = settings.trains.carSpacingTiles;
  const alongTrack = Array.from({ length: carCount }, (_unused, positionFromFront) =>
    placementBehindFront(layout, train, tilesBack + (positionFromFront + 0.5) * spacing),
  );
  const locomotiveFirst = train.locomotiveAtFront ? alongTrack : [...alongTrack].reverse();
  return locomotiveFirst.map((placement, index) => ({ ...placement, isLocomotive: index === 0 }));
}

/** The point `tilesBehind` tiles back from the front of the train along its trail (held at the trail's ends). */
export function placementBehindFront(layout: RailwayLayout, train: Train, tilesBehind: number): Omit<CarPlacement, 'isLocomotive'> {
  const trail = train.trail;
  const lastPair = Math.max(trail.tiles.length - 2, 0);
  const pairIndex = Math.min(Math.max(Math.floor(tilesBehind - trail.frontProgressTiles + 1), 0), lastPair);
  const ahead = trail.tiles[pairIndex] ?? { column: 0, row: 0 };
  const behind = trail.tiles[pairIndex + 1] ?? ahead;
  const behindAheadCentre = Math.min(Math.max(tilesBehind - tilesBehindFront(trail, pairIndex), 0), 1);
  const fromBehind = 1 - behindAheadCentre;
  const levelOf = (tile: TileCoordinate) => layout.trackTileByKey.get(tileKey(tile))?.railLevel ?? 0;
  const heightLevel = levelOf(behind) + (levelOf(ahead) - levelOf(behind)) * fromBehind;
  if (fromBehind <= 0.5) {
    const enteredFrom = trail.tiles[pairIndex + 2] ?? continuationBeyond(layout, behind, ahead);
    return { ...railPointInTile(behind, enteredFrom, ahead, fromBehind), heightLevel };
  }
  const leadsTo = trail.tiles[pairIndex - 1] ?? continuationBeyond(layout, ahead, behind);
  return { ...railPointInTile(ahead, behind, leadsTo, fromBehind - 1), heightLevel };
}

/** The track tile beyond `tile`, coming from `from`, preferring straight on at a junction; null at a buffer stop. */
function continuationBeyond(layout: RailwayLayout, tile: TileCoordinate, from: TileCoordinate): TileCoordinate | null {
  const onwards = trackNeighbours(layout, tile).filter((neighbour) => !sameTile(neighbour, from));
  return onwards.find((neighbour) => areInStraightLine(from, tile, neighbour)) ?? onwards[0] ?? null;
}
