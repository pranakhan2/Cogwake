// The buildings and production tab: every building with its storage, its
// production or construction progress, why it is stalled, and which
// storehouses and stations serve it.

import type { DebugContext } from '../../DebugContext';
import { DebugTable } from '../../window/DebugTable';
import { choiceField, element, toolbar } from '../../window/dom';
import type { DebugSection } from '../DebugSection';
import { IslandFilter } from '../islandFilter';
import { buildingFilters, buildingRows, type BuildingFilter, type BuildingRow } from './buildingRows';

export function buildingsSection(context: DebugContext): DebugSection {
  let kindFilter: BuildingFilter = 'all';
  const refresh = () => {
    const { state, gameData } = context.session;
    islandFilter.refreshChoices(state);
    table.update(buildingRows(state, gameData, islandFilter.value, kindFilter));
  };
  const islandFilter = new IslandFilter(context.session.state, () => refresh());
  const kindChoice = choiceField(
    'Show',
    buildingFilters.map((filter) => ({ value: filter, label: filter })),
    'all',
    (value) => {
      kindFilter = value;
      refresh();
    },
  );
  const table = new DebugTable<BuildingRow>(
    [
      { heading: 'Building', text: (row) => row.building },
      { heading: 'Island', text: (row) => row.island },
      { heading: 'Storage', text: (row) => row.storage, wraps: true },
      { heading: 'Production / construction', text: (row) => row.production, wraps: true },
      { heading: 'Stall', text: (row) => row.stall },
      { heading: 'Served by', text: (row) => row.servedBy, wraps: true },
    ],
    {
      keyOf: (row) => row.buildingId,
      onRowPress: (row) => context.show({ kind: 'building', buildingId: row.buildingId }),
      toneOf: (row) => (row.isStalled ? 'is-problem' : ''),
      emptyText: 'No buildings match.',
    },
  );
  return {
    title: 'Buildings',
    element: element('div', '', toolbar(islandFilter.element, kindChoice.element), table.element),
    refresh,
  };
}
