// The logistics tab, first and last parts: likely problems in plain words,
// works under way, sea routes, and storehouses. The railway and cart
// sections sit beside this file; tabCatalogue puts them in order.

import type { DebugContext } from '../../DebugContext';
import { DebugTable } from '../../window/DebugTable';
import type { DebugSection } from '../DebugSection';
import { islandTableSection } from '../islandTableSection';
import { findLogisticsProblems, type LogisticsProblem } from './problems/logisticsProblems';
import { seaRouteRows, type SeaRouteRow } from './seaRouteRows';
import { storehouseRows, type StorehouseRow } from './storehouseRows';
import { worksRows, type WorksRow } from './worksRows';

export function logisticsProblemsSection(context: DebugContext): DebugSection {
  return islandTableSection<LogisticsProblem>(context, {
    title: 'Likely problems',
    columns: [
      { heading: 'About', text: (row) => row.subject },
      { heading: 'Problem', text: (row) => row.problem, wraps: true },
    ],
    options: {
      keyOf: (row) => `${row.kind}|${row.subject}|${row.problem}`,
      onRowPress: (row) => {
        if (row.tile !== null) {
          context.show({ kind: 'tile', tile: row.tile });
        }
      },
      toneOf: (row) => (row.kind === 'railwayFault' ? 'is-problem' : 'is-warning'),
      emptyText: 'Nothing looks wrong.',
      narrowLayout: 'lines',
    },
    rowsFor: (state, data, islandFilter) =>
      findLogisticsProblems(state, data).filter((problem) => islandFilter === 'all' || problem.islandId === islandFilter || problem.islandId === null),
  });
}

export function worksSection(context: DebugContext): DebugSection {
  return islandTableSection<WorksRow>(context, {
    title: 'Works under way',
    columns: [
      { heading: 'Works', text: (row) => row.works },
      { heading: 'Island', text: (row) => row.island },
      { heading: 'What', text: (row) => row.what },
      { heading: 'Progress', text: (row) => row.progress, wraps: true },
      { heading: 'Builders', text: (row) => row.builders },
      { heading: 'Waiting for', text: (row) => row.waitingFor, wraps: true },
    ],
    options: {
      keyOf: (row) => row.worksId,
      onRowPress: (row) => {
        if (row.siteTile !== null) {
          context.show({ kind: 'tile', tile: row.siteTile });
        }
      },
      toneOf: (row) => (row.isStuck ? 'is-problem' : ''),
      emptyText: 'No works under way.',
    },
    rowsFor: worksRows,
  });
}

export function seaRoutesSection(context: DebugContext): DebugSection {
  const table = new DebugTable<SeaRouteRow>(
    [
      { heading: 'Route', text: (row) => row.route },
      { heading: 'Position', text: (row) => row.position, wraps: true },
      { heading: 'State', text: (row) => row.state, wraps: true },
      { heading: 'Hold', text: (row) => row.hold, wraps: true },
      { heading: 'Manifests', text: (row) => row.manifests, wraps: true },
      { heading: 'Warning', text: (row) => row.warning, wraps: true },
    ],
    {
      keyOf: (row) => row.seaRouteId,
      onRowPress: (row) => context.show({ kind: 'ship', seaRouteId: row.seaRouteId }),
      toneOf: (row) => (row.warning === '—' ? '' : 'is-warning'),
      emptyText: 'No sea routes.',
    },
  );
  return {
    title: 'Sea routes',
    element: table.element,
    refresh: () => table.update(seaRouteRows(context.session.state, context.session.gameData)),
  };
}

export function storehousesSection(context: DebugContext): DebugSection {
  return islandTableSection<StorehouseRow>(context, {
    title: 'Storehouses',
    columns: [
      { heading: 'Storehouse', text: (row) => row.storehouse },
      { heading: 'Island', text: (row) => row.island },
      { heading: 'Contents', text: (row) => row.contents, wraps: true },
      { heading: 'Carts', text: (row) => row.carts },
      { heading: 'Stations in cart reach', text: (row) => row.stationsLinked, wraps: true },
      { heading: 'Ships load here', text: (row) => row.shipsLoadHere },
    ],
    options: {
      keyOf: (row) => row.buildingId,
      onRowPress: (row) => context.show({ kind: 'building', buildingId: row.buildingId }),
      emptyText: 'No storehouses.',
    },
    rowsFor: storehouseRows,
  });
}
