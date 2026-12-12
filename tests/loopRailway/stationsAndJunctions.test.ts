// Stations close to junctions: a station goes only where the longest train
// allowed, standing at the platform, stays clear of every junction; side
// loops never crowd a station; and a train standing at a platform never
// holds a junction tile.

import { describe, expect, it } from 'vitest';
import { routeCircuit } from '../../src/simulation/loopRailway/circuitRouting';
import { addGoodsToPlatform, findLoopStationRefusal, legalStationTiles, placeLoopStation } from '../../src/simulation/loopRailway/loopStations';
import { stationStretchTiles, stretchHoldsStation } from '../../src/simulation/loopRailway/plainStretches';
import { heldTilesOf } from '../../src/simulation/loopRailway/trackHolding';
import { isJunction, networkOf, shapeOf } from '../../src/simulation/loopRailway/trackNetwork';
import { buyLoopTrain } from '../../src/simulation/loopRailway/trainPurchase';
import { tileKey } from '../../src/simulation/railway/tileSteps';
import { drawFinishedCircuit, flatGround, idIssuer, rectangleRailway, runTicks, settings, tile } from './loopTestGround';

const ground = flatGround(32, 22);

function loopWithSideLoop() {
  const issueId = idIssuer();
  const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
  drawFinishedCircuit(ground, railway, { from: tile(12, 5), to: tile(12, 1) }, issueId);
  return { railway, issueId };
}

describe('stations close to junctions', () => {
  it('needs plain track for the longest train about the platform', () => {
    expect(stationStretchTiles(settings)).toBe(7);
  });

  it('refuses a station a full-length train would foul a junction from, and lists where one may go', () => {
    const { railway } = loopWithSideLoop();
    const network = networkOf(railway);
    const legal = new Set(legalStationTiles(railway, settings).map(tileKey));
    let refusedNearJunction = 0;
    network.tiles.forEach((trackTile, index) => {
      const refusal = findLoopStationRefusal(railway, trackTile.tile, settings);
      expect(legal.has(tileKey(trackTile.tile))).toBe(refusal === null);
      if (shapeOf(network, index) === 'straight' && !trackTile.isBridge && !trackTile.hasLevelCrossing) {
        expect(refusal === null).toBe(stretchHoldsStation(network, index, settings));
        refusedNearJunction += refusal === 'tooCloseToJunction' ? 1 : 0;
      }
    });
    // The side loop's own straight tiles lie between its two junctions, too short a stretch.
    expect(refusedNearJunction).toBeGreaterThan(0);
    expect(legal.size).toBeGreaterThan(20);
  });

  it('never lays a side loop whose ends crowd a station between them', () => {
    const issueId = idIssuer();
    const railway = rectangleRailway(ground, 5, 5, 25, 15, issueId);
    expect(placeLoopStation(railway, tile(12, 5), settings, issueId).placed).toBe(true);
    const route = routeCircuit(ground, railway, { from: tile(12, 5), to: tile(12, 1) }, settings);
    expect(route.plan.isBuildable).toBe(true);
    drawFinishedCircuit(ground, railway, { from: tile(12, 5), to: tile(12, 1) }, issueId);
    const network = networkOf(railway);
    expect(stretchHoldsStation(network, network.indexByKey.get('12,5') ?? -1, settings)).toBe(true);
  });

  it('keeps a train standing at a platform off every junction', () => {
    const { railway, issueId } = loopWithSideLoop();
    const network = networkOf(railway);
    // The legal station tiles nearest a junction: a full-length train there stands right up to it.
    const legal = legalStationTiles(railway, settings);
    const junctionTiles = network.tiles.filter((_trackTile, index) => isJunction(network, index)).map((trackTile) => trackTile.tile);
    const distance = (at: { column: number; row: number }) => Math.min(...junctionTiles.map((junction) => Math.abs(junction.column - at.column) + Math.abs(junction.row - at.row)));
    const [nearest, secondNearest] = [...legal].sort((first, second) => distance(first) - distance(second));
    const placed = [nearest, secondNearest].map((at) => (at === undefined ? null : placeLoopStation(railway, at, settings, issueId)));
    const [from = null, to = null] = placed.map((result) => (result?.placed ? result.station : null));
    expect(from).not.toBeNull();
    expect(to).not.toBeNull();
    buyLoopTrain(railway, Array.from({ length: settings.track.trains.maximumWagons }, () => 'goodsWagon'), settings, issueId);
    let asked = 0;
    if (from !== null && to !== null) {
      asked += addGoodsToPlatform(from, 'wood', 30, { kind: 'station', stationId: to.id }, 0, settings);
      asked += addGoodsToPlatform(to, 'stone', 30, { kind: 'station', stationId: from.id }, 0, settings);
    }
    expect(asked).toBeGreaterThan(0);
    const junctionKeys = new Set(junctionTiles.map(tileKey));
    let standingChecks = 0;
    const events = runTicks(railway, issueId, 1, 4000, () => {
      for (const train of Object.values(railway.trains).filter((candidate) => candidate.activity.kind === 'atStation')) {
        standingChecks += 1;
        expect(heldTilesOf(train, settings).filter((held) => junctionKeys.has(tileKey(held)))).toEqual([]);
      }
    });
    expect(standingChecks).toBeGreaterThan(100);
    expect(events.filter((event) => event.kind === 'goodsDelivered').reduce((total, event) => total + (event.kind === 'goodsDelivered' ? event.amount : 0), 0)).toBe(asked);
  });
});
