// The population and jobs tab: every worker, filterable by island and by
// state, and every workplace and construction site with its posts. Tapping a
// row selects that worker or building in the game and moves the camera to it.

import type { DebugContext } from '../../DebugContext';
import { DebugTable } from '../../window/DebugTable';
import { choiceField, element, toolbar } from '../../window/dom';
import type { DebugSection } from '../DebugSection';
import { IslandFilter } from '../islandFilter';
import { workerRows, workerStateFilters, type WorkerRow, type WorkerStateFilter } from './workerRows';
import { workplaceRows, type WorkplaceRow } from './workplaceRows';

export function workersSection(context: DebugContext): DebugSection {
  let stateFilter: WorkerStateFilter = 'all';
  const refresh = () => {
    const { state, gameData } = context.session;
    islandFilter.refreshChoices(state);
    table.update(workerRows(state, gameData, islandFilter.value, stateFilter));
  };
  const islandFilter = new IslandFilter(context.session.state, () => refresh());
  const stateChoice = choiceField(
    'State',
    workerStateFilters.map((filter) => ({ value: filter, label: filter })),
    'all',
    (value) => {
      stateFilter = value;
      refresh();
    },
  );
  const table = new DebugTable<WorkerRow>(
    [
      { heading: 'Worker', text: (row) => row.workerId.replace('worker-', '#') },
      { heading: 'Island', text: (row) => row.island },
      { heading: 'Home', text: (row) => row.home },
      { heading: 'Workplace', text: (row) => row.workplace },
      { heading: 'Activity', text: (row) => row.activity },
      { heading: 'Journey leg', text: (row) => row.journeyLeg },
      { heading: 'Time left', text: (row) => row.timeLeft },
      { heading: 'Food', text: (row) => row.food },
    ],
    {
      keyOf: (row) => row.workerId,
      onRowPress: (row) => context.show({ kind: 'worker', workerId: row.workerId }),
      toneOf: (row) => (row.isHungry ? 'is-problem' : row.isJobless ? 'is-warning' : ''),
      emptyText: 'No workers match.',
    },
  );
  return {
    title: 'Workers',
    element: element('div', '', toolbar(islandFilter.element, stateChoice.element), table.element),
    refresh,
  };
}

export function workplacesSection(context: DebugContext): DebugSection {
  const refresh = () => {
    const { state, gameData } = context.session;
    islandFilter.refreshChoices(state);
    table.update(workplaceRows(state, gameData, islandFilter.value));
  };
  const islandFilter = new IslandFilter(context.session.state, () => refresh());
  const table = new DebugTable<WorkplaceRow>(
    [
      { heading: 'Workplace / site', text: (row) => row.building },
      { heading: 'Island', text: (row) => row.island },
      { heading: 'Posts', text: (row) => row.posts },
      { heading: 'Assigned', text: (row) => row.assigned, wraps: true },
      { heading: 'On site', text: (row) => row.onSite, wraps: true },
      { heading: 'Vacancy / progress', text: (row) => row.vacancy },
    ],
    {
      keyOf: (row) => row.workplaceId,
      onRowPress: (row) => context.show(row.worksTile === null ? { kind: 'building', buildingId: row.workplaceId } : { kind: 'tile', tile: row.worksTile }),
      toneOf: (row) => (row.hasProblem ? 'is-problem' : ''),
      emptyText: 'No workplaces or construction sites.',
    },
  );
  return {
    title: 'Workplaces and construction sites',
    element: element('div', '', toolbar(islandFilter.element), table.element),
    refresh,
  };
}
