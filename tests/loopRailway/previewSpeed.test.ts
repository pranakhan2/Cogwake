// How fast circuit previews and ticks run on a big island: a synthetic island
// of about 2,500 land tiles with hills and a lake. The times are printed for
// the record; the bounds asserted are loose, since test machines are shared.

import { describe, expect, it } from 'vitest';
import { routeCircuit } from '../../src/simulation/loopRailway/circuitRouting';
import { inputOfPlan } from '../../src/simulation/loopRailway/circuitWorks';
import { placeLoopStation, addGoodsToPlatform, addWaitingPassengers } from '../../src/simulation/loopRailway/loopStations';
import { advanceLoopRailway } from '../../src/simulation/loopRailway/loopRailwayTick';
import { buyLoopTrain } from '../../src/simulation/loopRailway/trainPurchase';
import { junctionPlacesOf } from '../../src/simulation/loopRailway/junctionPlaces';
import { networkOf } from '../../src/simulation/loopRailway/trackNetwork';
import { emptyHomeRailway, groundFromRows, idIssuer, layFinishedCircuit, rectangleRing, seededRandom, settings, tile } from './loopTestGround';

const sideTiles = 52;

/** Rolling ground: gentle hills one level up or down, a lake near the middle, ringed by sea. */
function bigIsland() {
  const rows: string[] = ['~'.repeat(sideTiles + 2)];
  for (let row = 0; row < sideTiles; row += 1) {
    let line = '~';
    for (let column = 0; column < sideTiles; column += 1) {
      const inLake = Math.hypot(column - 30, row - 22) < 4;
      const level = Math.round(1 + Math.sin(column / 7) * Math.cos(row / 9));
      line += inLake ? '~' : String(level);
    }
    rows.push(`${line}~`);
  }
  rows.push('~'.repeat(sideTiles + 2));
  return groundFromRows(rows);
}

function timeOf(work: () => void): number {
  const started = performance.now();
  work();
  return performance.now() - started;
}

function summary(times: readonly number[]): { median: number; worst: number } {
  const sorted = [...times].sort((first, second) => first - second);
  return { median: sorted[Math.floor(sorted.length / 2)] ?? 0, worst: sorted[sorted.length - 1] ?? 0 };
}

describe('preview speed on a 2,500-tile island', () => {
  const ground = bigIsland();
  const landTiles = ground.map.tiles.filter((mapTile) => mapTile.terrain !== 'ocean').length;
  const random = seededRandom(7);
  const pick = () => tile(1 + Math.floor(random() * sideTiles), 1 + Math.floor(random() * sideTiles));

  it('previews first loops and side loops quickly', () => {
    expect(landTiles).toBeGreaterThan(2400);
    const railway = emptyHomeRailway();
    const issueId = idIssuer();
    routeCircuit(ground, railway, { from: tile(5, 5), to: tile(20, 5) }, settings);
    const firstLoopTimes = Array.from({ length: 30 }, () => {
      const from = pick();
      const to = pick();
      return timeOf(() => routeCircuit(ground, railway, { from, to }, settings));
    });
    const first = routeCircuit(ground, railway, { from: tile(6, 8), to: tile(46, 8) }, settings);
    layFinishedCircuit(ground, railway, inputOfPlan(first.plan), issueId);
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const trackTiles = Object.values(railway.track);
      const from = trackTiles[Math.floor(random() * trackTiles.length)]?.tile ?? tile(6, 8);
      const route = routeCircuit(ground, railway, { from, to: pick() }, settings);
      if (route.plan.isBuildable) {
        layFinishedCircuit(ground, railway, inputOfPlan(route.plan), issueId);
      }
    }
    const sideLoopTimes = Array.from({ length: 30 }, () => {
      const trackTiles = Object.values(railway.track);
      const from = trackTiles[Math.floor(random() * trackTiles.length)]?.tile ?? tile(6, 8);
      const to = pick();
      return timeOf(() => routeCircuit(ground, railway, { from, to }, settings));
    });
    const firstLoops = summary(firstLoopTimes);
    const sideLoops = summary(sideLoopTimes);
    console.log(
      `land ${landTiles} tiles, network ${Object.keys(railway.track).length} tiles: ` +
        `first loop preview median ${firstLoops.median.toFixed(2)} ms, worst ${firstLoops.worst.toFixed(2)} ms; ` +
        `side loop preview median ${sideLoops.median.toFixed(2)} ms, worst ${sideLoops.worst.toFixed(2)} ms`,
    );
    expect(firstLoops.median).toBeLessThan(30);
    expect(sideLoops.median).toBeLessThan(30);

  });

  it('runs twelve trains in a fraction of a millisecond per tick', () => {
    // A loop round most of the island with two side loops: room under the cap for twelve trains.
    const railway = emptyHomeRailway();
    const issueId = idIssuer();
    layFinishedCircuit(ground, railway, { kind: 'firstLoop', routeTiles: rectangleRing(3, 3, 50, 50), returnLegTileKeys: new Set() }, issueId);
    for (const request of [{ from: tile(20, 3), to: tile(20, 14) }, { from: tile(50, 30), to: tile(40, 30) }]) {
      const route = routeCircuit(ground, railway, request, settings);
      if (route.plan.isBuildable) {
        layFinishedCircuit(ground, railway, inputOfPlan(route.plan), issueId);
      }
    }
    const stations = junctionPlacesOf(networkOf(railway), [])
      .filter((_place, index) => index % 20 === 0)
      .slice(0, 8)
      .map((place) => placeLoopStation(railway, place.tile, settings, issueId))
      .flatMap((result) => (result.placed ? [result.station] : []));
    for (let attempt = 0; attempt < 400 && Object.keys(railway.trains).length < 12; attempt += 1) {
      buyLoopTrain(railway, ['goodsWagon', 'passengerCarriage'], settings, issueId);
      advanceLoopRailway(railway, settings, attempt, issueId);
    }
    expect(Object.keys(railway.trains)).toHaveLength(12);
    stations.forEach((station, index) => {
      const next = stations[(index + 1) % stations.length] ?? station;
      addGoodsToPlatform(station, 'wood', 25, { kind: 'station', stationId: next.id }, 0, settings);
      addWaitingPassengers(station, next.id, [], 8, 0);
    });
    const tickTimes = Array.from({ length: 3000 }, (_unused, index) => timeOf(() => advanceLoopRailway(railway, settings, 1000 + index, issueId)));
    const ticks = summary(tickTimes);
    const average = tickTimes.reduce((total, time) => total + time, 0) / tickTimes.length;
    console.log(`12 trains on ${Object.keys(railway.track).length} tiles of track: tick average ${average.toFixed(3)} ms, median ${ticks.median.toFixed(3)} ms, worst ${ticks.worst.toFixed(2)} ms`);
    expect(average).toBeLessThan(2);
  });
});
