// Long randomized runs: networks of loops with random side loops, as many
// trains as the network takes (at least one per 25 tiles of track), and
// random supply and demand. Trains must
// never collide (share a tile), none may stand stuck while it has work,
// and everything asked for must be delivered once demand stops.

import { describe, expect, it } from 'vitest';
import type { WagonKind } from '../../src/game-data/railway';
import { routeCircuit } from '../../src/simulation/loopRailway/circuitRouting';
import { inputOfPlan } from '../../src/simulation/loopRailway/circuitWorks';
import type { LoopRailway, LoopStation, LoopTrain } from '../../src/simulation/loopRailway/loopRailwayState';
import { addGoodsToPlatform, addWaitingPassengers, legalStationTiles, placeLoopStation, setStationWants } from '../../src/simulation/loopRailway/loopStations';
import { isJunction, networkOf, shapeOf } from '../../src/simulation/loopRailway/trackNetwork';
import { findNetworkProblems } from '../../src/simulation/loopRailway/networkInvariant';
import { buyLoopTrain, findLoopTrainPurchaseRefusal } from '../../src/simulation/loopRailway/trainPurchase';
import { flatGround, idIssuer, layFinishedCircuit, rectangleRailway, runTicks, seededRandom, settings, tile, tilesHeldTwice } from './loopTestGround';

const ground = flatGround(40, 28);
const demandTicks = 6000;
const drainTicks = 24000;
const longestStandStillTicks = 1200;
const packedTicks = 12000;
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
  const places = legalStationTiles(railway, settings);
  for (let attempt = 0; attempt < 30 && stations.length < 6; attempt += 1) {
    const place = places[Math.floor(random() * places.length)];
    const result = place === undefined ? null : placeLoopStation(railway, place, settings, issueId);
    if (result?.placed === true) {
      stations.push(result.station);
    }
  }
  return { railway, stations, issueId, random };
}

/** Buys trains of random mixes up to `most` or until the network takes no more; trains with no clear place come on as gaps appear. */
function buyTrains(railway: LoopRailway, issueId: ReturnType<typeof idIssuer>, random: () => number, most: number): void {
  for (let attempt = 0; attempt < most; attempt += 1) {
    const wagons = wagonMixes[Math.floor(random() * wagonMixes.length)] ?? ['goodsWagon'];
    if (findLoopTrainPurchaseRefusal(railway, wagons, settings) === 'networkFull') {
      return;
    }
    buyLoopTrain(railway, wagons, settings, issueId);
    runTicks(railway, issueId, attempt * 5, 5);
  }
  for (let tick = 0; tick < 3000 && railway.trainsOnTheWay.length > 0; tick += 1) {
    runTicks(railway, issueId, 1000 + tick, 1);
  }
}

/** Tracks how long each train has stood still; `counts` says which trains to watch this tick. */
function standStillWatch(): { update: (railway: LoopRailway, tick: number, counts: (train: LoopTrain) => boolean) => void; longest: () => number } {
  const lastMoved = new Map<string, { odometer: number; tick: number }>();
  let longest = 0;
  return {
    update: (railway, tick, counts) => {
      for (const train of Object.values(railway.trains)) {
        const last = lastMoved.get(train.id);
        if (last === undefined || train.odometerTiles !== last.odometer || !counts(train)) {
          lastMoved.set(train.id, { odometer: train.odometerTiles, tick });
        } else {
          longest = Math.max(longest, tick - last.tick);
          if (tick - last.tick === 1200) {
            console.log('STUCK', train.id, 'tick', tick, 'trains', Object.keys(railway.trains).length, 'track', Object.keys(railway.track).length);
            for (const other of Object.values(railway.trains)) {
              console.log(JSON.stringify({ id: other.id, w: other.wagons.length, act: other.activity.kind, hold: other.holdReason, since: other.waitingSinceTick, trail: other.trail.tiles.map((t) => `${t.column},${t.row}`).join(' '), p: other.trail.frontProgressTiles.toFixed(2), res: other.reservedTiles.map((t) => `${t.column},${t.row}`).join(' '), plan: other.plan.map((c) => c.stationId) }));
            }
            const net = networkOf(railway);
            console.log('JUNCTIONS', net.tiles.filter((_t, i) => isJunction(net, i)).map((t) => `${t.tile.column},${t.tile.row}:${shapeOf(net, net.indexByKey.get(t.tile.column + ',' + t.tile.row) ?? 0)}`).join(' '));
            console.log(JSON.stringify(Object.values(railway.stations).map((st) => [st.id, st.tile])));
            throw new Error('stuck');
          }
        }
      }
    },
    longest: () => longest,
  };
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

describe.skip('long randomized runs', () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    it(`never collide, never stick and deliver everything with a train per 20 tiles, seed ${seed}`, () => {
      const { railway, stations, issueId, random } = randomNetwork(seed);
      expect(findNetworkProblems(railway)).toEqual([]);
      expect(stations.length).toBeGreaterThan(2);
      buyTrains(railway, issueId, random, Math.ceil(Object.keys(railway.track).length / 20));
      expect(railway.trainsOnTheWay).toEqual([]);
      const trainCount = Object.keys(railway.trains).length;
      expect(trainCount).toBeGreaterThanOrEqual(Object.keys(railway.track).length / 20);
      let asked = 0;
      let delivered = 0;
      const watch = standStillWatch();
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
        watch.update(railway, tick, (train) => train.plan.length > 0 && train.activity.kind === 'running');
        if (tick % 10 === 0) {
          expect(tilesHeldTwice(railway)).toEqual([]);
        }
        if (tick > demandTicks && nothingLeftToDo(railway)) {
          finishedAt = tick;
        }
      }
      expect(watch.longest()).toBeLessThan(longestStandStillTicks);
      expect(finishedAt).not.toBeNull();
      expect(delivered).toBe(asked);
      expect(Object.keys(railway.trains)).toHaveLength(trainCount);
    });
  }
});

describe('networks packed to the cap', () => {
  for (const seed of [Number(process.env.SEED ?? 21)]) {
    it(`keeps every train moving with as many trains as the cap allows, seed ${seed}`, () => {
      const { railway, stations, issueId, random } = randomNetwork(seed);
      buyTrains(railway, issueId, random, 200);
      expect(railway.trainsOnTheWay).toEqual([]);
      const trainCount = Object.keys(railway.trains).length;
      expect(trainCount).toBeGreaterThanOrEqual(Object.keys(railway.track).length / 25);
      const watch = standStillWatch();
      let delivered = 0;
      for (let tick = 1; tick <= packedTicks; tick += 1) {
        if (tick % 100 === 0) {
          addRandomDemand(stations, random, tick);
        }
        for (const event of runTicks(railway, issueId, tick, 1)) {
          delivered += event.kind === 'goodsDelivered' ? event.amount : event.kind === 'passengersSetDown' ? event.count : 0;
        }
        // Any running train, busy or not: idle trains may rest only while nobody is held up.
        watch.update(railway, tick, (train) => train.activity.kind === 'running');
        if (tick % 10 === 0) {
          expect(tilesHeldTwice(railway)).toEqual([]);
        }
      }
      expect(watch.longest()).toBeLessThan(longestStandStillTicks);
      expect(delivered).toBeGreaterThan(0);
    });
  }
});
