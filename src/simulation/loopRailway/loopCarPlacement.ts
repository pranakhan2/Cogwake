// Where to draw each car of a loop-railway train, for the 3D world. Like the
// old railway's trainCarPlacements: locomotive first, then each wagon,
// centred carSpacingTiles apart along the rails, following curves
// (trackCurves) and carrying the rails' height in levels. Trains here never
// turn round, so the locomotive always leads. Each car also has a pitch:
// nose up on a climb, down on a descent.
//
// `tilesBack` places the train as it stood that many tiles earlier, so the
// 3D world can blend smoothly between ticks (using odometerTiles).

import { terrainHeightSettings } from '../../game-data/terrainHeights';
import type { LoopRailwaySettings } from '../../game-data/loopRailway';
import type { CarPlacement } from '../railway/carPlacement';
import { railPointInTile } from '../railway/trackCurves';
import { tilesBehindFront } from '../railway/trainTrail';
import { tileKey } from '../railway/tileSteps';
import type { TileCoordinate } from '../world/worldState';
import type { LoopRailway, LoopTrain } from './loopRailwayState';
import { networkOf, type TrackNetwork } from './trackNetwork';

export interface LoopCarPlacement extends CarPlacement {
  /** Radians, positive nose up, for rails rising `levelHeightWorldUnits` a level over one tile. */
  readonly pitchRadians: number;
}

export function loopTrainCarPlacements(railway: LoopRailway, train: LoopTrain, settings: LoopRailwaySettings, tilesBack = 0): LoopCarPlacement[] {
  const network = networkOf(railway);
  const spacing = settings.track.trains.carSpacingTiles;
  return Array.from({ length: train.wagons.length + 1 }, (_unused, positionFromFront) => ({
    ...placementBehindFront(network, train, tilesBack + (positionFromFront + 0.5) * spacing),
    isLocomotive: positionFromFront === 0,
  }));
}

/** The point `tilesBehind` tiles back from the train's front along its trail (held at the trail's ends). */
function placementBehindFront(network: TrackNetwork, train: LoopTrain, tilesBehind: number): Omit<LoopCarPlacement, 'isLocomotive'> {
  const trail = train.trail;
  const lastPair = Math.max(trail.tiles.length - 2, 0);
  const pairIndex = Math.min(Math.max(Math.floor(tilesBehind - trail.frontProgressTiles + 1), 0), lastPair);
  const ahead = trail.tiles[pairIndex] ?? { column: 0, row: 0 };
  const behind = trail.tiles[pairIndex + 1] ?? ahead;
  const fromBehind = 1 - Math.min(Math.max(tilesBehind - tilesBehindFront(trail, pairIndex), 0), 1);
  const levelOf = (tile: TileCoordinate) => network.tiles[network.indexByKey.get(tileKey(tile)) ?? -1]?.railLevel ?? 0;
  const rise = levelOf(ahead) - levelOf(behind);
  const heightLevel = levelOf(behind) + rise * fromBehind;
  const pitchRadians = Math.atan(rise * terrainHeightSettings.levelHeightWorldUnits);
  if (fromBehind <= 0.5) {
    const enteredFrom = trail.tiles[pairIndex + 2] ?? neighbourOf(network, behind, 'entries');
    return { ...railPointInTile(behind, enteredFrom, ahead, fromBehind), heightLevel, pitchRadians };
  }
  const leadsTo = trail.tiles[pairIndex - 1] ?? neighbourOf(network, ahead, 'exits');
  return { ...railPointInTile(ahead, behind, leadsTo, fromBehind - 1), heightLevel, pitchRadians };
}

/** The track tile trains come from (or go to, straight on first) beyond the trail's ends. */
function neighbourOf(network: TrackNetwork, tile: TileCoordinate, way: 'entries' | 'exits'): TileCoordinate | null {
  const index = network.indexByKey.get(tileKey(tile));
  const neighbour = index === undefined ? undefined : network[way][index]?.[0];
  return neighbour === undefined ? null : (network.tiles[neighbour]?.tile ?? null);
}
