// The resource movements tab: the running log of every change in where goods
// are, newest first, filterable by resource, island and kind of movement,
// with pause, clear and copy; and per-island totals over the last minute,
// where a resource both shipped in and out of one island is flagged.

import type { ResourceKind } from '../../../game-data';
import type { DebugContext } from '../../DebugContext';
import { formatAmount, formatGameTime, movementDestination, movementLogAsText, movementSource } from '../../movements/formatMovement';
import { totalsWindowSeconds, type LoggedMovement } from '../../movements/MovementRecorder';
import type { IslandResourceTotals } from '../../movements/movementTotals';
import type { MovementKind } from '../../movements/movementTypes';
import { gameSecondsAt, islandNameOf } from '../../state/stateAccess';
import { copyText } from '../../window/copyText';
import { DebugTable } from '../../window/DebugTable';
import { choiceField, debugButton, element, setTextIfChanged, toolbar } from '../../window/dom';
import type { DebugSection } from '../DebugSection';
import { IslandFilter } from '../islandFilter';

/** Rows drawn at once; the whole log (up to its cap) is kept and copied. */
const rowsShown = 200;

const movementKindGroups: Record<string, readonly MovementKind[] | null> = {
  'all kinds': null,
  'production and use': ['produced', 'consumed', 'eaten'],
  'collection and supply': ['collected', 'supplied', 'transferred', 'deliveredToSite'],
  'carts': ['collected', 'supplied', 'loadedOntoCart', 'unloadedFromCart'],
  'trains and ships': ['loaded', 'unloaded'],
  'construction': ['paidForConstruction', 'refunded', 'deliveredToSite'],
  'unexplained': ['moved', 'lost', 'appeared'],
  'debug tools': ['addedByDebug', 'removedByDebug'],
};

export function movementLogSection(context: DebugContext): DebugSection {
  const { gameData } = context.session;
  let resourceFilter: ResourceKind | 'all' = 'all';
  let kindGroup = 'all kinds';
  let shownVersion = -1;
  const matching = (): LoggedMovement[] => {
    const kinds = movementKindGroups[kindGroup] ?? null;
    return context.recorder.entries.filter(
      (movement) =>
        (resourceFilter === 'all' || movement.resource === resourceFilter) &&
        (kinds === null || kinds.includes(movement.kind)) &&
        (islandFilter.value === 'all' || movement.from?.islandId === islandFilter.value || movement.to?.islandId === islandFilter.value),
    );
  };
  const refresh = (force = false) => {
    islandFilter.refreshChoices(context.session.state);
    setTextIfChanged(pauseButton, context.recorder.isPaused ? 'Resume log' : 'Pause log');
    if (!force && shownVersion === context.recorder.version) {
      return;
    }
    shownVersion = context.recorder.version;
    const rows = matching();
    const newestFirst: LoggedMovement[] = [];
    for (let index = rows.length - 1; index >= 0 && newestFirst.length < rowsShown; index -= 1) {
      newestFirst.push(rows[index] as LoggedMovement);
    }
    table.update(newestFirst);
    setTextIfChanged(count, `${rows.length} matching of ${context.recorder.entries.length} kept${rows.length > rowsShown ? `; newest ${rowsShown} shown` : ''}`);
  };
  const islandFilter = new IslandFilter(context.session.state, () => refresh(true));
  const resourceChoice = choiceField<ResourceKind | 'all'>(
    'Resource',
    [{ value: 'all', label: 'All' }, ...gameData.resourceKinds.map((resource) => ({ value: resource, label: resource }))],
    'all',
    (value) => {
      resourceFilter = value;
      refresh(true);
    },
  );
  const kindChoice = choiceField('Kind', Object.keys(movementKindGroups).map((group) => ({ value: group, label: group })), 'all kinds', (value) => {
    kindGroup = value;
    refresh(true);
  });
  const pauseButton = debugButton('Pause log', () => {
    context.recorder.setPaused(!context.recorder.isPaused);
    refresh(true);
  });
  const count = element('p', 'debug-note');
  const sectionElement = element('div', '');
  const copyButton = debugButton('Copy as text', () => {
    void copyText(movementLogAsText(matching(), gameData), sectionElement).then((how) => setTextIfChanged(count, how === 'copied' ? 'Copied to the clipboard.' : 'Shown below for copying.'));
  });
  const table = new DebugTable<LoggedMovement>(
    [
      { heading: 'Game time', text: (movement) => formatGameTime(gameSecondsAt(gameData, movement.tick)) },
      { heading: 'Kind', text: (movement) => movement.kind },
      { heading: 'Amount', text: (movement) => `${formatAmount(movement.amount)} ${movement.resource}` },
      { heading: 'From', text: movementSource },
      { heading: 'To', text: movementDestination },
    ],
    {
      keyOf: (movement) => String(movement.sequence),
      onRowPress: (movement) => {
        const buildingId = movement.to?.buildingId ?? movement.from?.buildingId ?? null;
        const tile = movement.to?.tile ?? movement.from?.tile ?? null;
        if (buildingId !== null) {
          context.show({ kind: 'building', buildingId });
        } else if (tile !== null) {
          context.show({ kind: 'tile', tile });
        }
      },
      toneOf: (movement) =>
        movement.kind === 'lost' || movement.kind === 'appeared' ? 'is-problem' : movement.kind === 'moved' ? 'is-warning' : '',
      maximumRows: rowsShown,
      emptyText: 'No movements recorded yet.',
      narrowLayout: 'lines',
    },
  );
  const clearButton = debugButton('Clear', () => {
    context.recorder.clear();
    refresh(true);
  });
  sectionElement.append(
    toolbar(resourceChoice.element, islandFilter.element, kindChoice.element),
    toolbar(pauseButton, clearButton, copyButton),
    count,
    table.element,
  );
  return { title: 'Movement log', element: sectionElement, refresh: () => refresh() };
}

export function lastMinuteTotalsSection(context: DebugContext): DebugSection {
  const table = new DebugTable<IslandResourceTotals>(
    [
      { heading: 'Island', text: (row) => islandNameOf(context.session.state, row.islandId) },
      { heading: 'Resource', text: (row) => row.resource },
      { heading: 'Produced', text: (row) => formatAmount(row.totals.produced), headedInLine: true },
      { heading: 'Consumed', text: (row) => formatAmount(row.totals.consumed), headedInLine: true },
      { heading: 'Shipped in', text: (row) => formatAmount(row.totals.shippedIn), headedInLine: true },
      { heading: 'Shipped out', text: (row) => formatAmount(row.totals.shippedOut), headedInLine: true },
      { heading: 'Note', text: (row) => (row.isShippedBothWays ? 'shipped both ways: goods may be going round in a loop' : '') },
    ],
    {
      keyOf: (row) => `${row.islandId}|${row.resource}`,
      toneOf: (row) => (row.isShippedBothWays ? 'is-warning' : ''),
      narrowLayout: 'lines',
      emptyText: 'Nothing produced, consumed or shipped in the last minute.',
    },
  );
  return {
    title: `Per island, last ${totalsWindowSeconds} s of game time`,
    element: table.element,
    refresh: () => table.update(context.recorder.totalsOverTheLastMinute()),
  };
}
