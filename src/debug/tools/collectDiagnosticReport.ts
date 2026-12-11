// Gathers everything the diagnostic report holds from the running page (the
// world, the movement log, the frame timings, the browser and screen) and
// hands it to the pure report builder.

import type { DebugContext } from '../DebugContext';
import { movementAsText } from '../movements/formatMovement';
import { saveGameToJson } from '../state/simulationQueries';
import { islandNameOf } from '../state/stateAccess';
import { buildDiagnosticReport } from './diagnosticReport';
import { summariseState } from './stateSummary';

/** The tail of the movement log the report carries; the whole log can be copied from its tab. */
const movementsInReport = 1000;

export function collectDiagnosticReport(context: DebugContext, includeSave: boolean): string {
  const { state, gameData } = context.session;
  const frames = context.frames.figures(performance.now());
  const diagnostics = context.worldView?.diagnostics ?? null;
  return buildDiagnosticReport({
    generatedAt: new Date().toISOString(),
    summary: summariseState(state, gameData),
    recentMovements: context.recorder.entries.slice(-movementsInReport).map((movement) => movementAsText(movement, gameData)),
    perIslandTotalsLastMinute: context.recorder
      .totalsOverTheLastMinute()
      .map(
        (row) =>
          `${islandNameOf(state, row.islandId)} ${row.resource}: produced ${row.totals.produced}, consumed ${row.totals.consumed}, shipped in ${row.totals.shippedIn}, shipped out ${row.totals.shippedOut}${row.isShippedBothWays ? ' (BOTH WAYS)' : ''}`,
      ),
    performance: {
      framesPerSecond: Number(frames.framesPerSecond.toFixed(1)),
      averageFrameMilliseconds: Number(frames.averageFrameMilliseconds.toFixed(2)),
      worstFrameMilliseconds: Number(frames.worstFrameMilliseconds.toFixed(2)),
      ticksPerSecond: frames.ticksPerSecond,
      averageTickMilliseconds: frames.averageTickMilliseconds,
      averageScriptMilliseconds: diagnostics?.averageScriptMilliseconds ?? null,
      drawCalls: diagnostics?.drawCalls ?? null,
      triangles: diagnostics?.triangles ?? null,
      qualityTier: context.worldView?.qualityTier ?? 'no 3D view',
      qualityPreference: context.worldView?.qualityPreference ?? null,
      gameSpeed: context.clock.speed,
      paused: String(context.session.isPaused),
      debugMillisecondsPerSecond: Number(frames.debugMillisecondsPerSecond.toFixed(2)),
    },
    environment: {
      userAgent: navigator.userAgent,
      platform: navigator.platform,
      language: navigator.language,
      screen: `${screen.width}×${screen.height}`,
      viewport: `${window.innerWidth}×${window.innerHeight}`,
      devicePixelRatio: window.devicePixelRatio,
      orientation: screen.orientation?.type ?? null,
      touchPoints: navigator.maxTouchPoints,
      coarsePointer: window.matchMedia('(pointer: coarse)').matches,
      address: window.location.href,
    },
    modifications: context.modifications.list,
    saveJson: includeSave ? saveGameToJson(state) : null,
  });
}
