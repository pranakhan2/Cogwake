// The drawings each map overlay makes on the overlay canvas, in screen
// pixels. World points are projected through `project`, which places them on
// the ground (tile column, row → world x, z; see the 3D convention).

import type { GameData } from '../../game-data';
import type { GameState } from '../../simulation';
import { isStalledProducer } from '../tabs/buildings/buildingRows';
import { buildingWithId, buildingsOf, catchmentRadiusOf, constructionOf, isStorehouseKind, workersOf } from '../state/stateAccess';

export interface OverlayPainter {
  readonly drawing: CanvasRenderingContext2D;
  readonly state: GameState;
  readonly data: GameData;
  project(column: number, row: number, heightAboveGround?: number): { readonly left: number; readonly top: number } | null;
}

/** Workers drawn at most, so a crowded island cannot slow the frame. */
const mostJourneysDrawn = 300;
/** Points per tile along a catchment's edge, so the outline follows hills. */
const edgePointsPerTile = 2;

const colours = {
  storehouseCatchment: 'rgba(80, 160, 255, 0.95)',
  stationCatchment: 'rgba(255, 170, 60, 0.95)',
  journeyToWork: 'rgba(90, 230, 120, 0.9)',
  journeyHome: 'rgba(200, 140, 255, 0.9)',
  stalled: 'rgba(255, 70, 70, 0.95)',
} as const;

export function drawCatchments(painter: OverlayPainter): void {
  const { drawing, data } = painter;
  drawing.lineWidth = 2;
  drawing.setLineDash([6, 4]);
  for (const building of buildingsOf(painter.state)) {
    const radius = catchmentRadiusOf(data, building);
    if (radius === null || constructionOf(building) !== null) {
      continue;
    }
    drawing.strokeStyle = isStorehouseKind(data, building) ? colours.storehouseCatchment : colours.stationCatchment;
    traceSquare(painter, building.tile.column, building.tile.row, radius + 0.5);
    drawing.stroke();
  }
  drawing.setLineDash([]);
}

/** Outlines the square of `halfSize` tiles around a tile centre, following the ground. */
function traceSquare(painter: OverlayPainter, column: number, row: number, halfSize: number): void {
  const corners = [
    [column - halfSize, row - halfSize],
    [column + halfSize, row - halfSize],
    [column + halfSize, row + halfSize],
    [column - halfSize, row + halfSize],
  ] as const;
  const steps = Math.max(1, Math.round(halfSize * 2 * edgePointsPerTile));
  painter.drawing.beginPath();
  let penDown = false;
  corners.forEach(([startColumn, startRow], index) => {
    const [endColumn, endRow] = corners[(index + 1) % corners.length] ?? corners[0];
    for (let step = 0; step <= steps; step += 1) {
      const fraction = step / steps;
      const point = painter.project(startColumn + (endColumn - startColumn) * fraction, startRow + (endRow - startRow) * fraction);
      if (point === null) {
        penDown = false;
      } else if (penDown) {
        painter.drawing.lineTo(point.left, point.top);
      } else {
        painter.drawing.moveTo(point.left, point.top);
        penDown = true;
      }
    }
  });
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
        points.push(...leg.path);
      } else {
        const alighting = buildingWithId(state, leg.alightingStationId);
        if (alighting !== null) {
          points.push(alighting.tile);
        }
      }
    }
    strokePolyline(painter, points);
    const destination = buildingWithId(state, journey.destinationBuildingId);
    const end = destination === null ? null : painter.project(destination.tile.column, destination.tile.row);
    if (end !== null) {
      drawing.fillStyle = drawing.strokeStyle;
      drawing.fillRect(end.left - 3, end.top - 3, 6, 6);
    }
  }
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
