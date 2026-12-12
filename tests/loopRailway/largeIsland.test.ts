// Islands are about to grow to some 2,500 tiles. On such an island (rolling
// hills and a lake), a network of ten or more circuits built the way a
// player would, with stations, a train for every 20 tiles of track (at least
// twelve) and random supply and demand for a long run: trains never share a
// tile, none stands stuck with work, the network stays sound, everything
// asked for is delivered, and the tick stays cheap.

import { describe, expect, it } from 'vitest';
import type { WagonKind } from '../../src/game-data/railway';
import { routeCircuit } from '../../src/simulation/loopRailway/circuitRouting';
import { inputOfPlan } from '../../src/simulation/loopRailway/circuitWorks';
import type { LoopRailway, LoopStation } from '../../src/simulation/loopRailway/loopRailwayState';
import { addGoodsToPlatform, addWaitingPassengers, legalStationTiles, placeLoopStation } from '../../src/simulation/loopRailway/loopStations';
import { advanceLoopRailway } from '../../src/simulation/loopRailway/loopRailwayTick';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { circuitCount } from '../../src/simulation/loopRailway/networkMeasures';
import { networkOf } from '../../src/simulation/loopRailway/trackNetwork';
import { networkHoldsTrains } from '../../src/simulation/loopRailway/trainCapacity';
import { buyLoopTrain, findLoopTrainPurchaseRefusal } from '../../src/simulation/loopRailway/trainPurchase';
import { emptyHomeRailway, idIssuer, layFinishedCircuit, rollingIsland, seededRandom, settings, tile, tilesHeldTwice } from './loopTestGround';

const sideTiles = 52;
const ground = rollingIsland(sideTiles);
const demandTicks = 12000;
const drainTicks = 24000;
const wagonMixes: WagonKind[][] = [['goodsWagon'], ['passengerCarriage'], ['goodsWagon', 'passengerCarriage'], ['goodsWagon', 'goodsWagon']];

function islandNetwork(seed: number): { railway: LoopRailway; issueId: ReturnType<typeof idIssuer>; random: () => number } {
  const random = seededRandom(seed);
  const issueId = idIssuer();
  const railway = emptyHomeRailway();
  const first = routeCircuit(ground, railway, { from: tile(4, 6), to: tile(48, 6) }, settings);
  layFinishedCircuit(ground, railway, inputOfPlan(first.plan), issueId);
  const pick = () => tile(1 + Math.floor(random() * sideTiles), 1 + Math.floor(random() * sideTiles));
  for (let attempt = 0; attempt < 60 && circuitCount(networkOf(railway)) < 12; attempt += 1) {
    const trackTiles = Object.values(railway.track);
    const from = trackTiles[Math.floor(random() * trackTiles.length)]?.tile ?? tile(4, 6);
    const route = routeCircuit(ground, railway, { from, to: pick() }, settings);
    if (route.plan.isBuildable) {
      layFinishedCircuit(ground, railway, inputOfPlan(route.plan), issueId);
    }
  }
  return { railway, issueId, random };
}

function placeStations(railway: LoopRailway, issueId: ReturnType<typeof idIssuer>, random: () => number): LoopStation[] {
  const stations: LoopStation[] = [];
  for (let attempt = 0; attempt < 60 && stations.length < 10; attempt += 1) {
    const legal = legalStationTiles(railway, settings);
    const at = legal[Math.floor(random() * legal.length)];
    const result = at === undefined ? null : placeLoopStation(railway, at, settings, issueId);
    if (result?.placed === true) {
      stations.push(result.station);
    }
  }
  return stations;
}

function addDemand(stations: readonly LoopStation[], random: () => number, tick: number): number {
  const from = stations[Math.floor(random() * stations.length)];
  const others = stations.filter((station) => station !== from);
  const to = others[Math.floor(random() * others.length)];
  if (from === undefined || to === undefined) {
    return 0;
  }
  const amount = 1 + Math.floor(random() * 12);
  if (random() < 0.6) {
    return addGoodsToPlatform(from, 'wood', amount, { kind: 'station', stationId: to.id }, tick, settings);
  }
  addWaitingPassengers(from, to.id, [], amount, tick);
  return amount;
}

describe('a 2,500-tile island with ten or more circuits', () => {
  for (const seed of [3, 8]) {
    it(`runs a train per 20 tiles through 20 minutes of demand, then delivers everything, without a jam, seed ${seed}`, () => {
      const { railway, issueId, random } = islandNetwork(seed);
      const landTiles = ground.map.tiles.filter((mapTile) => mapTile.terrain !== 'ocean').length;
      expect(landTiles).toBeGreaterThan(2400);
      expect(findNetworkProblems(railway)).toEqual([]);
      expect(circuitCount(networkOf(railway))).toBeGreaterThanOrEqual(10);
      const stations = placeStations(railway, issueId, random);
      expect(stations.length).toBeGreaterThanOrEqual(6);
      const trackTiles = Object.keys(railway.track).length;
      const wanted = Math.max(12, Math.ceil(trackTiles / 20));
      // The free first train counts towards them.
      for (let bought = Object.keys(railway.trains).length; bought < wanted; bought += 1) {
        const wagons = wagonMixes[Math.floor(random() * wagonMixes.length)] ?? ['goodsWagon'];
        expect(findLoopTrainPurchaseRefusal(railway, wagons, settings)).toBeNull();
        buyLoopTrain(railway, wagons, settings, issueId);
        advanceLoopRailway(railway, settings, bought, issueId);
      }
      for (let tick = 0; tick < 3000 && railway.trainsOnTheWay.length > 0; tick += 1) {
        advanceLoopRailway(railway, settings, 100 + tick, issueId);
      }
      expect(railway.trainsOnTheWay).toEqual([]);
      const trainCount = Object.keys(railway.trains).length;
      expect(trainCount).toBe(wanted);

      let asked = 0;
      let delivered = 0;
      let longestStandStill = 0;
      let totalMilliseconds = 0;
      let worstMilliseconds = 0;
      let ticksRun = 0;
      const lastMoved = new Map<string, { odometer: number; tick: number }>();
      let finishedAt: number | null = null;
      for (let tick = 1; tick <= demandTicks + drainTicks && finishedAt === null; tick += 1) {
        if (tick <= demandTicks && tick % 60 === 0) {
          asked += addDemand(stations, random, tick);
        }
        const started = performance.now();
        const events = advanceLoopRailway(railway, settings, 10000 + tick, issueId);
        const spent = performance.now() - started;
        totalMilliseconds += spent;
        worstMilliseconds = Math.max(worstMilliseconds, spent);
        ticksRun += 1;
        for (const event of events) {
          delivered += event.kind === 'goodsDelivered' ? event.amount : event.kind === 'passengersSetDown' ? event.count : 0;
        }
        for (const train of Object.values(railway.trains)) {
          const last = lastMoved.get(train.id);
          const hasWork = train.plan.length > 0 && train.activity.kind === 'running';
          if (last === undefined || train.odometerTiles !== last.odometer || !hasWork) {
            lastMoved.set(train.id, { odometer: train.odometerTiles, tick });
          } else {
            longestStandStill = Math.max(longestStandStill, tick - last.tick);
          }
        }
        if (tick % 20 === 0) {
          expect(tilesHeldTwice(railway)).toEqual([]);
        }
        const nothingLeft =
          Object.values(railway.stations).every((station) => station.goods.length === 0 && station.passengers.length === 0) &&
          Object.values(railway.trains).every((train) => train.goods.length === 0 && train.passengers.length === 0);
        if (tick > demandTicks && nothingLeft) {
          finishedAt = tick;
        }
      }
      let capForTwoWagons = 0;
      while (networkHoldsTrains(networkOf(railway), Array.from({ length: capForTwoWagons + 1 }, () => 2), settings)) {
        capForTwoWagons += 1;
      }
      console.log(
        `seed ${seed}: ${trainCount} trains (the cap allows ${capForTwoWagons} two-wagon trains), ${trackTiles} tiles of track, ${circuitCount(networkOf(railway))} circuits, ${stations.length} stations; ` +
          `${ticksRun} ticks, average ${(totalMilliseconds / ticksRun).toFixed(3)} ms, worst ${worstMilliseconds.toFixed(2)} ms; ` +
          `longest stand-still with work ${longestStandStill} ticks; delivered ${delivered} of ${asked}`,
      );
      expect(longestStandStill).toBeLessThan(1200);
      expect(finishedAt).not.toBeNull();
      expect(delivered).toBe(asked);
      expect(totalMilliseconds / ticksRun).toBeLessThan(2);
    }, 120000);
  }
});
