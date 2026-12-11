// The diagnostic report the owner can send to the developers: a JSON
// document with the world's summary, the recent movement log, performance
// figures, the browser and screen, the debug tools used, and optionally the
// whole save so the situation can be loaded and reproduced.

import type { DebugModification } from './DebugModifications';
import type { StateSummary } from './stateSummary';

export interface DiagnosticReportInput {
  /** When the report was made, as an ISO date and time. */
  readonly generatedAt: string;
  readonly summary: StateSummary;
  /** Most recent last, already as text lines. */
  readonly recentMovements: readonly string[];
  readonly perIslandTotalsLastMinute: readonly string[];
  readonly performance: Readonly<Record<string, string | number | null>>;
  readonly environment: Readonly<Record<string, string | number | boolean | null>>;
  readonly modifications: readonly DebugModification[];
  /** The save as JSON text, or null to leave it out. */
  readonly saveJson: string | null;
}

export const diagnosticReportFormat = 'cogwake-diagnostic-report-1';

export function buildDiagnosticReport(input: DiagnosticReportInput): string {
  const report = {
    format: diagnosticReportFormat,
    generatedAt: input.generatedAt,
    debugModified: input.modifications.length > 0,
    debugModifications: input.modifications.map((modification) => `tick ${modification.tick}: ${modification.description}`),
    state: input.summary,
    perIslandTotalsLastMinute: input.perIslandTotalsLastMinute,
    recentMovements: input.recentMovements,
    performance: input.performance,
    environment: input.environment,
    save: input.saveJson === null ? null : (JSON.parse(input.saveJson) as unknown),
  };
  return JSON.stringify(report, null, 2);
}

/** "cogwake-report-seed1234-tick5600.json" */
export function diagnosticReportFileName(summary: StateSummary): string {
  return `cogwake-report-seed${summary.seed}-tick${summary.tick}.json`;
}
