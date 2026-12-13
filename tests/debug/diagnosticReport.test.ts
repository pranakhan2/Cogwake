// The diagnostic report and the state summary inside it.

import { describe, expect, it } from 'vitest';
import { gameData } from '../../src/game-data';
import { buildDiagnosticReport, diagnosticReportFileName, diagnosticReportFormat } from '../../src/debug/tools/diagnosticReport';
import { summariseState } from '../../src/debug/tools/stateSummary';
import { debugAddResources, debugCompleteCurrentMilestone, debugFinishAllWorks } from '../../src/debug/tools/developmentCheats';
import { createNewGame } from '../../src/simulation/world/createNewGame';
import { executeCommand, layCircuitCommandFor, planDrawnCircuit, saveGameToJson } from '../../src/simulation';
import { addStation, layFinishedLoop, loopAlong } from '../helpers/railwayWorld';
import { build, createSmallWorld } from '../helpers/smallWorld';
import { homeDepot, testSeed } from '../helpers/testWorld';

function reportFor(includeSave: boolean, modifications: Array<{ tick: number; description: string }> = []) {
  const state = createNewGame(testSeed);
  return JSON.parse(
    buildDiagnosticReport({
      generatedAt: '2026-12-11T12:00:00.000Z',
      summary: summariseState(state, gameData),
      recentMovements: ['t=0:01.0  tick 10  produced  1 wood  — → lumberCamp #5'],
      perIslandTotalsLastMinute: [],
      performance: { framesPerSecond: 60 },
      environment: { viewport: '1024×1366' },
      modifications,
      saveJson: includeSave ? saveGameToJson(state) : null,
    }),
  ) as Record<string, unknown>;
}

describe('buildDiagnosticReport', () => {
  it('is JSON with the format, the state summary, the movements, performance and environment', () => {
    const report = reportFor(false);
    expect(report.format).toBe(diagnosticReportFormat);
    expect((report.state as { seed: number }).seed).toBe(testSeed);
    expect(report.recentMovements).toHaveLength(1);
    expect(report.performance).toEqual({ framesPerSecond: 60 });
    expect(report.environment).toEqual({ viewport: '1024×1366' });
    expect(report.save).toBeNull();
    expect(report.debugModified).toBe(false);
  });

  it('carries the whole save when asked, so the developers can load the situation', () => {
    const save = reportFor(true).save as { saveFormatVersion: number; state: { seed: number } };
    expect(save.state.seed).toBe(testSeed);
    expect(save.saveFormatVersion).toBeGreaterThan(0);
  });

  it('marks the session as debug-modified and lists the debug changes', () => {
    const report = reportFor(false, [{ tick: 42, description: 'Added 50 wood to depot #1.' }]);
    expect(report.debugModified).toBe(true);
    expect(report.debugModifications).toEqual(['tick 42: Added 50 wood to depot #1.']);
  });
});

describe('summariseState', () => {
  it('describes each island with its storage, buildings and workers', () => {
    const state = createNewGame(testSeed);
    const summary = summariseState(state, gameData);
    const home = summary.islands.find((island) => island.buildingsByKind.depot === 1);
    expect(home).toBeDefined();
    expect(home?.workers).toBe(0);
    expect(summary.currentMilestone).toBe(gameData.milestones[0]?.id);
    expect(diagnosticReportFileName(summary)).toBe(`cogwake-report-seed${testSeed}-tick0.json`);
  });

  it('sums up the railways, roads, stations, carts, works and likely problems', () => {
    const state = createSmallWorld();
    build(state, 'depot', 5, 5);
    layFinishedLoop(state, loopAlong({ column: 20, row: 2 }, { column: 35, row: 2 }, 3));
    addStation(state, { column: 30, row: 2 });
    const transport = summariseState(state, gameData).transport;
    expect(transport.railwaysAndRoads[0]).toMatch(/^Home island: 36 tiles in 1 circuit, .*roads 0 tiles/);
    expect(transport.stations).toHaveLength(1);
    // The first loop brings the company's free train.
    expect(transport.trains).toEqual([expect.stringMatching(/^train #\d+ \(Home island\): 1 goodsWagon, 1 passengerCarriage/)]);
    expect(transport.works).toEqual([]);
    expect(transport.likelyProblems).toEqual(expect.arrayContaining([expect.stringMatching(/^station #\d+: nothing reaches it by cart/)]));
  });
});

describe('development cheats', () => {
  it('add goods to a storehouse no further than its capacity', () => {
    const state = createNewGame(testSeed);
    const depot = homeDepot(state);
    depot.storage.stone = 0;
    const capacity = gameData.buildings.depot.storageCapacityPerResource;
    expect(debugAddResources(state, gameData, depot.id, 'stone', capacity + 10)).toContain('capacity reached');
    expect(depot.storage.stone).toBe(capacity);
  });

  it("add goods to a station's platform no further than it holds", () => {
    const state = createSmallWorld();
    layFinishedLoop(state, loopAlong({ column: 3, row: 2 }, { column: 20, row: 2 }, 3));
    const station = addStation(state, { column: 10, row: 2 });
    expect(debugAddResources(state, gameData, station.id, 'wood', 100)).toMatch(/^Added 30 wood to station #\d+ \(capacity reached\)\.$/);
    expect(station.storage.wood).toBe(gameData.railway.track.stationPlatformCapacityPerResource);
  });

  it('finish every works at once through the works rules, so the track is laid', () => {
    const state = createSmallWorld();
    build(state, 'depot', 5, 5, { wood: 200, stone: 200 });
    const route = loopAlong({ column: 3, row: 8 }, { column: 14, row: 8 }, 3);
    expect(executeCommand(state, gameData, layCircuitCommandFor(planDrawnCircuit(state, gameData, route))).succeeded).toBe(true);
    expect(Object.keys(state.works)).toHaveLength(1);
    expect(debugFinishAllWorks(state, gameData)).toBe('Finished 1 works.');
    expect(state.works).toEqual({});
    expect(Object.keys(state.railways[Object.keys(state.railways)[0] ?? '']?.track ?? {})).toHaveLength(route.length);
  });

  it('complete the current milestone as the milestone system would', () => {
    const state = createNewGame(testSeed);
    debugCompleteCurrentMilestone(state, gameData);
    expect(state.progression.completedMilestoneIds).toEqual([gameData.milestones[0]?.id]);
  });
});
