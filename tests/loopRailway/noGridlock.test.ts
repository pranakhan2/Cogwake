// Long randomized runs: networks of loops with random side loops, as many
// trains as the network takes, and random supply and demand. Trains must
// never collide (share a tile), none may stand stuck while it has work,
// and everything asked for must be delivered once demand stops.

import { describe, expect, it } from 'vitest';
import type { WagonKind } from '../../src/game-data/railway';
import { routeCircuit } from '../../src/simulation/loopRailway/circuitRouting';
import { inputOfPlan } from '../../src/simulation/loopRailway/circuitWorks';
import { junctionPlacesOf } from '../../src/simulation/loopRailway/junctionPlaces';
import type { LoopRailway, LoopStation } from '../../src/simulation/loopRailway/loopRailwayState';
import { addGoodsToPlatform, addWaitingPassengers, placeLoopStation, setStationWants } from '../../src/simulation/loopRailway/loopStations';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { networkOf } from '../../src/simulation/loopRailway/trackNetwork';
import { buyLoopTrain, findLoopTrainPurchaseRefusal } from '../../src/simulation/loopRailway/trainPurchase';
import { flatGround, idIssuer, layFinishedCircuit, rectangleRailway, runTicks, seededRandom, settings, tile, tilesHeldTwice } from './loopTestGround';

const ground = flatGround(40, 28);
const demandTicks = 6000;
const drainTicks = 24000;
const longestStandStillTicks = 1200;
const wagonMixes: WagonKind[][] = [['goodsWagon'], ['passengerCarriage'], ['goodsWagon', 'passengerCarriage'], ['goodsWagon', 'goodsWagon']];

function randomNetwork(seed: number): { railway: LoopRailway; stations: LoopStation[]; issueId: ReturnType<typeof idIssuer>; random: () => number } {
  const random = seededRandom(seed);
  const issueId = idIssuer();
  const railway = rectangleRailway(ground, 4, 4, 34, 22, issueId);
  const pick = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const trackTiles = Object.values(railway.track);
    const from = trackTiles[Math.floor(random() * trackTiles.length)]?.tile ?? tile(4, 4);
    const route = routeCircuit(ground, railway, { from, to: tile(pick(1, 38), pick(1, 26)) }, settings);
    if (route.plan.isBuildable) {
      layFinishedCircuit(ground, railway, inputOfPlan(route.plan), issueId);
    }
  }
  const stations: LoopStation[] = [];
  const places = junctionPlacesOf(networkOf(railway), []);
  for (let attempt = 0; attempt < 30 && stations.length < 6; attempt += 1) {
    const place = places[Math.floor(random() * places.length)];
    const result = place === undefined ? null : placeLoopStation(railway, place.tile, settings, issueId);
    if (result?.placed === true) {
      stations.push(result.station);
    }
  }
  return { railway, stations, issueId, random };
}

function buyTrainsUntilFull(railway: LoopRailway, issueId: ReturnType<typeof idIssuer>, random: () => number): void {
  for (let attempt = 0; attempt < 40 && Object.keys(railway.trains).length < 12; attempt += 1) {
    const wagons = wagonMixes[Math.floor(random() * wagonMixes.length)] ?? ['goodsWagon'];
    if (findLoopTrainPurchaseRefusal(railway, wagons, settings) === 'networkFull') {
      return;
    }
    if (!buyLoopTrain(railway, wagons, settings, issueId).bought) {
      runTicks(railway, issueId, 0, 30);
    }
  }
}

function addRandomDemand(stations: readonly LoopStation[], random: () => number, tick: number): number {
  const from = stations[Math.floor(random() * stations.length)];
  const others = stations.filter((station) => station !== from);
  const to = others[Math.floor(random() * others.length)];
  if (from === undefined || to === undefined) {
    return 0;
  }
  const amount = 1 + Math.floor(random() * 12);
  const kind = random();
  if (kind < 0.4) {
    return addGoodsToPlatform(from, 'wood', amount, { kind: 'station', stationId: to.id }, tick, settings);
  }
  if (kind < 0.7) {
    // Stone comes from the first half of the stations and is wanted by the second half, so none is wanted where it lies.
    const half = Math.ceil(stations.length / 2);
    const quarry = stations[Math.floor(random() * half)] ?? from;
    const builder = stations[half + Math.floor(random() * (stations.length - half))] ?? to;
    setStationWants(builder, { ...builder.wants, stone: (builder.wants.stone ?? 0) + amount });
    return addGoodsToPlatform(quarry, 'stone', amount, { kind: 'anyStationWanting' }, tick, settings);
  }
  addWaitingPassengers(from, to.id, [], amount, tick);
  return amount;
}

function nothingLeftToDo(railway: LoopRailway): boolean {
  const platformsEmpty = Object.values(railway.stations).every((station) => station.goods.length === 0 && station.passengers.length === 0);
  const trainsEmpty = Object.values(railway.trains).every((train) => train.goods.length === 0 && train.passengers.length === 0);
  return platformsEmpty && trainsEmpty;
}

describe('long randomized runs', () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    it(`never collide, never stick and deliver everything on seed ${seed}`, () => {
      const { railway, stations, issueId, random } = randomNetwork(seed);
      expect(findNetworkProblems(railway)).toEqual([]);
      expect(stations.length).toBeGreaterThan(2);
      buyTrainsUntilFull(railway, issueId, random);
      const trainCount = Object.keys(railway.trains).length;
      expect(trainCount).toBeGreaterThan(2);
      let asked = 0;
      let delivered = 0;
      const lastMovedTick = new Map<string, { odometer: number; tick: number }>();
      let longestStandStill = 0;
      let finishedAt: number | null = null;
      for (let tick = 1; tick <= demandTicks + drainTicks && finishedAt === null; tick += 1) {
        if (tick <= demandTicks && tick % 100 === 0) {
          asked += addRandomDemand(stations, random, tick);
        }
        for (const event of runTicks(railway, issueId, tick, 1)) {
          if (event.kind === 'goodsDelivered' || event.kind === 'passengersSetDown') {
            delivered += event.kind === 'goodsDelivered' ? event.amount : event.count;
          }
        }
        for (const train of Object.values(railway.trains)) {
          const last = lastMovedTick.get(train.id);
          const hasWork = train.plan.length > 0 && train.activity.kind === 'running';
          if (last === undefined || train.odometerTiles !== last.odometer || !hasWork) {
            lastMovedTick.set(train.id, { odometer: train.odometerTiles, tick });
          } else {
            longestStandStill = Math.max(longestStandStill, tick - last.tick);
          }
        }
        if (tick % 10 === 0) {
          expect(tilesHeldTwice(railway)).toEqual([]);
        }
        if (tick > demandTicks && nothingLeftToDo(railway)) {
          finishedAt = tick;
        }
      }
      expect(longestStandStill).toBeLessThan(longestStandStillTicks);
      expect(finishedAt).not.toBeNull();
      expect(delivered).toBe(asked);
      expect(Object.keys(railway.trains)).toHaveLength(trainCount);
    });
  }
});
