// The land stock section of the buildings tab: every producer that works the
// land, with what is left in its reach and whether it will hold.

import type { DebugContext } from '../../DebugContext';
import { DebugTable } from '../../window/DebugTable';
import { element, toolbar } from '../../window/dom';
import type { DebugSection } from '../DebugSection';
import { IslandFilter } from '../islandFilter';
import { landStockRows, type LandStockRow } from './landStockRows';

export function landStockSection(context: DebugContext): DebugSection {
  const refresh = () => {
    const { state, gameData } = context.session;
    islandFilter.refreshChoices(state);
    table.update(landStockRows(state, gameData, islandFilter.value));
  };
  const islandFilter = new IslandFilter(context.session.state, () => refresh());
  const table = new DebugTable<LandStockRow>(
    [
      { heading: 'Producer', text: (row) => row.building },
      { heading: 'Island', text: (row) => row.island },
      { heading: 'Ground in reach', text: (row) => row.ground },
      { heading: 'Stock', text: (row) => row.stock },
      { heading: 'Change', text: (row) => row.flow, wraps: true },
      { heading: 'Outlook', text: (row) => row.outlook, wraps: true },
    ],
    {
      keyOf: (row) => row.buildingId,
      onRowPress: (row) => context.show({ kind: 'building', buildingId: row.buildingId }),
      toneOf: (row) => (row.isThin ? 'is-problem' : ''),
      emptyText: 'No producer works the land yet.',
    },
  );
  return {
    title: 'Land stock',
    element: element('div', '', toolbar(islandFilter.element), table.element),
    refresh,
  };
}
