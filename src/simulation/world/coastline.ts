// Raises an island out of the ocean with an organic, wavy coastline.
//
// The coast is a circle whose radius swells and shrinks with the angle
// around the centre (a few overlapping sine waves). Because every coastline
// point is visible in a straight line from the centre, the island has no
// holes and no separate fragments, apart from what tile rounding leaves;
// those are tidied up afterwards.

import type { IslandGenerationSettings, IslandRole } from '../../game-data';
import {
  coordinatesOfIsland,
  type GenerationGrid,
  islandRoleAt,
  setTile,
  terrainAt,
} from './generationGrid';
import type { SeededRandom } from './SeededRandom';
import { allCoordinatesOf, allNeighboursOf, edgeNeighboursOf } from './tileMap';
import type { TileCoordinate } from './worldState';

/** Number of bulges per full turn for each wave that shapes the coast. */
const coastlineWaveFrequencies: readonly number[] = [2, 3, 5];

type RadiusAtAngle = (angleRadians: number) => number;

function createCoastlineShape(settings: IslandGenerationSettings, random: SeededRandom): RadiusAtAngle {
  const waveWeights = coastlineWaveFrequencies.map(() => random.nextBetween(0.3, 1));
  const totalWeight = waveWeights.reduce((sum, weight) => sum + weight, 0);
  const waves = coastlineWaveFrequencies.map((frequency, index) => ({
    frequency,
    // Scaled so that the waves together never move the coast by more than the roughness.
    amplitude: (settings.coastlineRoughness * (waveWeights[index] ?? 0)) / totalWeight,
    phaseRadians: random.nextBetween(0, 2 * Math.PI),
  }));
  return (angleRadians) => {
    const swell = waves.reduce(
      (sum, wave) => sum + wave.amplitude * Math.sin(wave.frequency * angleRadians + wave.phaseRadians),
      0,
    );
    return settings.averageRadiusTiles * (1 + swell);
  };
}

export function raiseIsland(
  grid: GenerationGrid,
  settings: IslandGenerationSettings,
  centre: TileCoordinate,
  random: SeededRandom,
): void {
  const radiusAtAngle = createCoastlineShape(settings, random);
  // The waves together never swell the coast by more than the roughness.
  const farthestCoast = settings.averageRadiusTiles * (1 + settings.coastlineRoughness) + 1;
  for (const coordinate of allCoordinatesOf(grid)) {
    const eastwardOffset = coordinate.column - centre.column;
    const southwardOffset = coordinate.row - centre.row;
    const distance = Math.hypot(eastwardOffset, southwardOffset);
    if (distance > farthestCoast) {
      continue;
    }
    const angle = Math.atan2(southwardOffset, eastwardOffset);
    const isOpenOcean = islandRoleAt(grid, coordinate) === null;
    if (isOpenOcean && distance <= radiusAtAngle(angle)) {
      setTile(grid, coordinate, 'grass', settings.role);
    }
  }
  sinkFragmentsCutOffFromCentre(grid, settings.role, centre);
}

/** Returns to ocean any land of the island not joined edge-to-edge to its centre. */
function sinkFragmentsCutOffFromCentre(grid: GenerationGrid, role: IslandRole, centre: TileCoordinate): void {
  const joined = tilesReachableFrom(grid, centre, (coordinate) => islandRoleAt(grid, coordinate) === role);
  for (const coordinate of coordinatesOfIsland(grid, role)) {
    if (!joined.has(keyOf(coordinate))) {
      setTile(grid, coordinate, 'ocean', null);
    }
  }
}

/** Turns enclosed lakes (ocean not connected to the map's edge) into land of the surrounding island. */
export function fillEnclosedLakes(grid: GenerationGrid): void {
  const mapEdgeOcean = allCoordinatesOf(grid).filter(
    (coordinate) => isOnMapEdge(grid, coordinate) && terrainAt(grid, coordinate) === 'ocean',
  );
  const openSea = new Set<string>();
  for (const start of mapEdgeOcean) {
    if (!openSea.has(keyOf(start))) {
      const reached = tilesReachableFrom(grid, start, (coordinate) => terrainAt(grid, coordinate) === 'ocean');
      reached.forEach((key) => openSea.add(key));
    }
  }
  for (const coordinate of allCoordinatesOf(grid)) {
    if (terrainAt(grid, coordinate) === 'ocean' && !openSea.has(keyOf(coordinate))) {
      const surroundingRole = edgeNeighboursOf(grid, coordinate)
        .map((neighbour) => islandRoleAt(grid, neighbour))
        .find((role) => role !== null);
      setTile(grid, coordinate, 'grass', surroundingRole ?? null);
    }
  }
}

/** Marks every land tile that touches ocean, even only at a corner, as its island's kind of coast. */
export function markCoasts(grid: GenerationGrid, islands: readonly IslandGenerationSettings[]): void {
  const coastTiles = allCoordinatesOf(grid).filter(
    (coordinate) =>
      terrainAt(grid, coordinate) !== 'ocean' &&
      allNeighboursOf(grid, coordinate).some((neighbour) => terrainAt(grid, neighbour) === 'ocean'),
  );
  for (const coordinate of coastTiles) {
    const role = islandRoleAt(grid, coordinate);
    setTile(grid, coordinate, islands.find((island) => island.role === role)?.coast ?? 'shore', role);
  }
}

function isOnMapEdge(grid: GenerationGrid, coordinate: TileCoordinate): boolean {
  return (
    coordinate.column === 0 ||
    coordinate.row === 0 ||
    coordinate.column === grid.widthTiles - 1 ||
    coordinate.row === grid.heightTiles - 1
  );
}

function keyOf(coordinate: TileCoordinate): string {
  return `${coordinate.column},${coordinate.row}`;
}

/** Flood fill across edge neighbours; returns the keys of every tile reached. */
function tilesReachableFrom(
  grid: GenerationGrid,
  start: TileCoordinate,
  canEnter: (coordinate: TileCoordinate) => boolean,
): Set<string> {
  const reached = new Set<string>([keyOf(start)]);
  const toVisit: TileCoordinate[] = [start];
  for (let next = toVisit.pop(); next !== undefined; next = toVisit.pop()) {
    for (const neighbour of edgeNeighboursOf(grid, next)) {
      if (!reached.has(keyOf(neighbour)) && canEnter(neighbour)) {
        reached.add(keyOf(neighbour));
        toVisit.push(neighbour);
      }
    }
  }
  return reached;
}
