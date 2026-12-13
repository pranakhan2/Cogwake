// How fast drawing previews and ticks run on a big island: a synthetic island
// of about 2,500 land tiles with hills and a lake. The times are printed for
// the record; the bounds asserted are loose, since test machines are shared.

import { describe, expect, it } from 'vitest';
import { routeStretch } from '../../src/simulation/loopRailway/stretchRouting';
import { placeLoopStation, addGoodsToPlatform, addWaitingPassengers, legalStationTiles } from '../../src/simulation/loopRailway/loopStations';
import { advanceLoopRailway } from '../../src/simulation/loopRailway/loopRailwayTick';
import { buyLoopTrain } from '../../src/simulation/loopRailway/trainPurchase';
import { networkOf } from '../../src/simulation/loopRailway/trackNetwork';
import { networkHoldsTrains } from '../../src/simulation/loopRailway/trainCapacity';
import { drawSideLoopThrough, emptyHomeRailway, rollingIsland, idIssuer, layFirstLoop, rectangleRing, seededRandom, settings, tile } from './loopTestGround';

const sideTiles = 52;
const oneFrameMilliseconds = 16;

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
  const ground = rollingIsland(sideTiles);
  const landTiles = ground.map.tiles.filter((mapTile) => mapTile.terrain !== 'ocean').length;
  const random = seededRandom(7);
  const pick = () => tile(1 + Math.floor(random() * sideTiles), 1 + Math.floor(random() * sideTiles));

  it('previews drags on open ground and off the track quickly', () => {
    expect(landTiles).toBeGreaterThan(2400);
    const railway = emptyHomeRailway();
    const issueId = idIssuer();
    routeStretch(ground, railway, { from: tile(5, 5), to: tile(20, 5) }, settings);
    // A drag on open ground, with the finger passing a point on the way.
    const firstLoopTimes = Array.from({ length: 30 }, () => {
      const from = pick();
      const through = [pick()];
      const to = pick();
      return timeOf(() => routeStretch(ground, railway, { from, through, to }, settings));
    });
    layFirstLoop(ground, railway, rectangleRing(6, 8, 46, 40), issueId);
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const trackTiles = Object.values(railway.track);
      const from = trackTiles[Math.floor(random() * trackTiles.length)]?.tile ?? tile(6, 8);
      drawSideLoopThrough(ground, railway, from, pick(), issueId);
    }
    // A drag out from the track and back onto it.
    const sideLoopTimes = Array.from({ length: 30 }, () => {
      const trackTiles = Object.values(railway.track);
      const from = trackTiles[Math.floor(random() * trackTiles.length)]?.tile ?? tile(6, 8);
      const back = trackTiles[Math.floor(random() * trackTiles.length)]?.tile ?? tile(6, 8);
      const through = [pick()];
      return timeOf(() => routeStretch(ground, railway, { from, through, to: back }, settings));
    });
    const firstLoops = summary(firstLoopTimes);
    const sideLoops = summary(sideLoopTimes);
    console.log(
      `land ${landTiles} tiles, network ${Object.keys(railway.track).length} tiles: ` +
        `open-ground drag preview median ${firstLoops.median.toFixed(2)} ms, worst ${firstLoops.worst.toFixed(2)} ms; ` +
        `track-to-track drag preview median ${sideLoops.median.toFixed(2)} ms, worst ${sideLoops.worst.toFixed(2)} ms`,
    );
    let capForTwoWagons = 0;
    while (networkHoldsTrains(networkOf(railway), Array.from({ length: capForTwoWagons + 1 }, () => 2), settings)) {
      capForTwoWagons += 1;
    }
    console.log(`the cap allows ${capForTwoWagons} two-wagon trains on this network`);
    // Measured about 2 ms and 3 ms here, and about 6 ms on the slower publishing machine.
    // What matters to the player is that a preview fits inside one drawn frame.
    expect(firstLoops.median).toBeLessThan(oneFrameMilliseconds);
    expect(sideLoops.median).toBeLessThan(oneFrameMilliseconds);

  });

  it('runs twelve trains in a fraction of a millisecond per tick', () => {
    // A loop round most of the island with two side loops: room under the cap for twelve trains.
    const railway = emptyHomeRailway();
    const issueId = idIssuer();
    layFirstLoop(ground, railway, rectangleRing(3, 3, 50, 50), issueId);
    drawSideLoopThrough(ground, railway, tile(20, 3), tile(23, 14), issueId);
    drawSideLoopThrough(ground, railway, tile(50, 30), tile(40, 33), issueId);
    const stations = legalStationTiles(railway, settings)
      .filter((_place, index) => index % 20 === 0)
      .slice(0, 8)
      .map((place) => placeLoopStation(railway, place, settings, issueId))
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
