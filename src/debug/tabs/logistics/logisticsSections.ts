// The logistics tab: train lines and sea routes (where each vehicle is, what
// it carries and for where, what it loads next), and stations and
// storehouses (what waits there, what is kept back for local consumers, and
// what the next train will take). Railway and road sections join this tab's
// list in tabCatalogue when those systems are wired in.

import type { DebugContext } from '../../DebugContext';
import { DebugTable } from '../../window/DebugTable';
import { element, toolbar } from '../../window/dom';
import type { DebugSection } from '../DebugSection';
import { IslandFilter } from '../islandFilter';
import { stopRows, storehouseRows, type StopRow, type StorehouseRow } from './stopRows';
import { seaRouteRows, trainLineRows, type SeaRouteRow, type TrainLineRow } from './vehicleRows';

export function trainLinesSection(context: DebugContext): DebugSection {
  const table = new DebugTable<TrainLineRow>(
    [
      { heading: 'Line', text: (row) => row.line },
      { heading: 'Stops', text: (row) => row.stops },
      { heading: 'Position', text: (row) => row.position, wraps: true },
      { heading: 'State', text: (row) => row.state, wraps: true },
      { heading: 'Cargo aboard (→ destination)', text: (row) => row.cargo, wraps: true },
      { heading: 'Passengers', text: (row) => row.passengers, wraps: true },
      { heading: 'Next departure loads', text: (row) => row.nextLoad, wraps: true },
    ],
    {
      keyOf: (row) => row.trainLineId,
      onRowPress: (row) => context.show({ kind: 'train', trainLineId: row.trainLineId }),
      emptyText: 'No train lines.',
    },
  );
  return {
    title: 'Train lines',
    element: table.element,
    refresh: () => table.update(trainLineRows(context.session.state, context.session.gameData)),
  };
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

export function stationsSection(context: DebugContext): DebugSection {
  const refresh = () => {
    const { state, gameData } = context.session;
    islandFilter.refreshChoices(state);
    table.update(stopRows(state, gameData, islandFilter.value));
  };
  const islandFilter = new IslandFilter(context.session.state, () => refresh());
  const table = new DebugTable<StopRow>(
    [
      { heading: 'Station', text: (row) => row.station },
      { heading: 'Island', text: (row) => row.island },
      { heading: 'Lines', text: (row) => row.lines },
      { heading: 'Trains put goods down in', text: (row) => row.receivingPlace, wraps: true },
      { heading: 'Platform', text: (row) => row.platform, wraps: true },
      { heading: 'Kept for local consumers (stock/target)', text: (row) => row.keptForConsumers, wraps: true },
      { heading: 'Next train would load', text: (row) => row.nextTrainLoads, wraps: true },
    ],
    {
      keyOf: (row) => row.buildingId,
      onRowPress: (row) => context.show({ kind: 'building', buildingId: row.buildingId }),
      emptyText: 'No stations.',
    },
  );
  return {
    title: 'Stations',
    element: element('div', '', toolbar(islandFilter.element), table.element),
    refresh,
  };
}

export function storehousesSection(context: DebugContext): DebugSection {
  const refresh = () => {
    const { state, gameData } = context.session;
    islandFilter.refreshChoices(state);
    table.update(storehouseRows(state, gameData, islandFilter.value));
  };
  const islandFilter = new IslandFilter(context.session.state, () => refresh());
  const table = new DebugTable<StorehouseRow>(
    [
      { heading: 'Storehouse', text: (row) => row.storehouse },
      { heading: 'Island', text: (row) => row.island },
      { heading: 'Contents', text: (row) => row.contents, wraps: true },
      { heading: 'Stations reaching it', text: (row) => row.servingStops },
      { heading: 'Ships load here', text: (row) => row.shipsLoadHere },
    ],
    {
      keyOf: (row) => row.buildingId,
      onRowPress: (row) => context.show({ kind: 'building', buildingId: row.buildingId }),
      emptyText: 'No storehouses.',
    },
  );
  return {
    title: 'Storehouses',
    element: element('div', '', toolbar(islandFilter.element), table.element),
    refresh,
  };
}
