// The drawings each map overlay makes on the overlay canvas, in screen
// pixels. World points are projected through `project`, which places them on
// the ground (tile column, row → world x, z; see the 3D convention).

import type { GameData } from '../../game-data';
import { findNetworkProblems, type GameState, type LoopRailway, type NetworkProblem, type TileCoordinate } from '../../simulation';
import { isStalledProducer } from '../tabs/buildings/buildingRows';
import { worksSiteTile } from '../state/simulationQueries';
import { buildingWithId, buildingsOf, workersOf } from '../state/stateAccess';
import { cartsOf, stationWithId } from '../state/transportAccess';

export interface OverlayPainter {
  readonly drawing: CanvasRenderingContext2D;
  readonly state: GameState;
  readonly data: GameData;
  project(column: number, row: number, heightAboveGround?: number): { readonly left: number; readonly top: number } | null;
}

/** Workers drawn at most, so a crowded island cannot slow the frame. */
const mostJourneysDrawn = 300;

const colours = {
  loadedCart: 'rgba(255, 170, 60, 0.95)',
  emptyCart: 'rgba(80, 160, 255, 0.95)',
  journeyToWork: 'rgba(90, 230, 120, 0.9)',
  journeyHome: 'rgba(200, 140, 255, 0.9)',
  stalled: 'rgba(255, 70, 70, 0.95)',
  networkProblem: 'rgba(255, 40, 200, 0.95)',
} as const;

/** The rest of every moving cart's trip, dashed: orange with goods aboard, blue empty. */
export function drawCartTrips(painter: OverlayPainter): void {
  const { drawing } = painter;
  drawing.lineWidth = 2;
  drawing.setLineDash([6, 4]);
  for (const cart of cartsOf(painter.state)) {
    if (cart.leg === null) {
      continue;
    }
    const secondsAlong = cart.leg.secondsAlong;
    const tilesAhead = cart.leg.path.tiles.filter((_tile, index) => (cart.leg?.path.secondsAtTile[index] ?? 0) >= secondsAlong);
    drawing.strokeStyle = cart.load === null ? colours.emptyCart : colours.loadedCart;
    strokePolyline(painter, [cart.tile, ...tilesAhead]);
  }
  drawing.setLineDash([]);
}

export function drawJourneys(painter: OverlayPainter): void {
  const { drawing, state } = painter;
  drawing.lineWidth = 2;
  let drawn = 0;
  for (const worker of workersOf(state)) {
    const activity = worker.activity;
    if (drawn >= mostJourneysDrawn || (activity.kind !== 'walking' && activity.kind !== 'waitingForTrain' && activity.kind !== 'ridingTrain')) {
      continue;
    }
    drawn += 1;
    const journey = activity.journey;
    drawing.strokeStyle = journey.purpose === 'toWork' ? colours.journeyToWork : colours.journeyHome;
    const points: Array<{ readonly column: number; readonly row: number }> = [worker.position];
    for (const leg of journey.legs.slice(journey.currentLegIndex)) {
      if (leg.kind === 'walk') {
        points.push(...leg.path.tiles);
      } else {
        const alighting = stationWithId(state, leg.alightingStationId);
        if (alighting !== null) {
          points.push(alighting.station.tile);
        }
      }
    }
    strokePolyline(painter, points);
    const destination = destinationTile(state, journey.destinationId);
    const end = destination === null ? null : painter.project(destination.column, destination.row);
    if (end !== null) {
      drawing.fillStyle = drawing.strokeStyle;
      drawing.fillRect(end.left - 3, end.top - 3, 6, 6);
    }
  }
}

/** Where a journey ends: a home or workplace building, or the site of the works being built. */
function destinationTile(state: GameState, destinationId: string): TileCoordinate | null {
  const works = state.works?.[destinationId];
  return works === undefined ? (buildingWithId(state, destinationId)?.tile ?? null) : worksSiteTile(state, works);
}

function strokePolyline(painter: OverlayPainter, points: ReadonlyArray<{ readonly column: number; readonly row: number }>): void {
  painter.drawing.beginPath();
  let penDown = false;
  for (const point of points) {
    const projected = painter.project(point.column, point.row, 0.3);
    if (projected === null) {
      penDown = false;
    } else if (penDown) {
      painter.drawing.lineTo(projected.left, projected.top);
    } else {
      painter.drawing.moveTo(projected.left, projected.top);
      penDown = true;
    }
  }
  painter.drawing.stroke();
}

export function drawStalledProducers(painter: OverlayPainter): void {
  const { drawing } = painter;
  drawing.lineWidth = 3;
  drawing.strokeStyle = colours.stalled;
  drawing.fillStyle = colours.stalled;
  drawing.font = '600 12px ui-monospace, monospace';
  for (const building of buildingsOf(painter.state).filter(isStalledProducer)) {
    const centre = painter.project(building.tile.column, building.tile.row, 0.5);
    const edge = painter.project(building.tile.column + 0.6, building.tile.row, 0.5);
    if (centre === null || edge === null) {
      continue;
    }
    const radius = Math.max(10, Math.hypot(edge.left - centre.left, edge.top - centre.top));
    drawing.beginPath();
    drawing.arc(centre.left, centre.top, radius, 0, Math.PI * 2);
    drawing.stroke();
    drawing.fillText(building.production?.stall ?? '', centre.left + radius + 4, centre.top + 4);
  }
}

/**
 * Breaks in the railway's one rule (findNetworkProblems: an exit off the
 * track, a piece that is not legal, track some train could not get round
 * from, a station off plain straight track): a magenta cross and the kind on
 * each tile. Any of them is a bug.
 */
export function drawNetworkProblems(painter: OverlayPainter): void {
  const { drawing } = painter;
  drawing.lineWidth = 3;
  drawing.strokeStyle = colours.networkProblem;
  drawing.fillStyle = colours.networkProblem;
  drawing.font = '600 12px ui-monospace, monospace';
  for (const railway of Object.values(painter.state.railways)) {
    for (const problem of problemsOf(railway)) {
      const centre = painter.project(problem.tile.column, problem.tile.row, 0.2);
      if (centre === null) {
        continue;
      }
      const arm = 8;
      drawing.beginPath();
      drawing.moveTo(centre.left - arm, centre.top - arm);
      drawing.lineTo(centre.left + arm, centre.top + arm);
      drawing.moveTo(centre.left + arm, centre.top - arm);
      drawing.lineTo(centre.left - arm, centre.top + arm);
      drawing.stroke();
      drawing.fillText(problem.kind, centre.left + arm + 4, centre.top + 4);
    }
  }
}

/** The check walks the whole network, so it runs again only when the track or the stations change, not every frame. */
const problemsByRailway = new WeakMap<LoopRailway, { readonly key: string; readonly problems: readonly NetworkProblem[] }>();

function problemsOf(railway: LoopRailway): readonly NetworkProblem[] {
  const key = `${railway.trackRevision}|${Object.keys(railway.stations).join(',')}`;
  const cached = problemsByRailway.get(railway);
  if (cached !== undefined && cached.key === key) {
    return cached.problems;
  }
  const problems = findNetworkProblems(railway);
  problemsByRailway.set(railway, { key, problems });
  return problems;
}
