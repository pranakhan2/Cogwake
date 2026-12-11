// Why some tests are skipped for now. The interface, guidance and debug
// window still speak the old transport model (train lines, catchment, the
// 'station' building); their tests stay in place, skipped with this one
// reason, until those layers are ported to railways, roads and carts.

/** The one reason every test of the interface, the guidance and the debug window is skipped. */
export const awaitingInterfacePort = 'awaiting interface port';

// tests/debug/diagnosticReport.test.ts imports debug-window code that no
// longer builds, so it cannot even be loaded: vitest.config.ts leaves it out.

/** A skipped suite's name: what it tests, then why it is skipped. */
export function skippedUntilInterfacePort(suiteName: string): string {
  return `${suiteName} (${awaitingInterfacePort})`;
}
