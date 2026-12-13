// The logistics tab's railway sections: each island's railway and roads at a
// glance, every station, and every train with what it will load next.

import type { DebugContext } from '../../DebugContext';
import { DebugTable } from '../../window/DebugTable';
import type { DebugSection } from '../DebugSection';
import { islandTableSection } from '../islandTableSection';
import { islandTransportRows, stationRows, type IslandTransportRow, type StationRow } from './railwayRows';
import { trainRows, type TrainRow } from './trainRows';

export function islandTransportSection(context: DebugContext): DebugSection {
  const table = new DebugTable<IslandTransportRow>(
    [
      { heading: 'Island', text: (row) => row.island },
      { heading: 'Railway', text: (row) => row.railway, wraps: true },
      { heading: 'Stations and trains', text: (row) => row.stationsAndTrains },
      { heading: 'Wait', text: (row) => row.wait },
      { heading: 'Moved', text: (row) => row.moved, wraps: true },
      { heading: 'Roads', text: (row) => row.roads },
    ],
    { keyOf: (row) => row.islandId, emptyText: 'No islands.' },
  );
  return {
    title: 'Railways and roads',
    element: table.element,
    refresh: () => table.update(islandTransportRows(context.session.state, context.session.gameData)),
  };
}

export function stationsSection(context: DebugContext): DebugSection {
  return islandTableSection<StationRow>(context, {
    title: 'Stations',
    columns: [
      { heading: 'Station', text: (row) => row.station },
      { heading: 'Island', text: (row) => row.island },
      { heading: 'Trains calling', text: (row) => row.trains },
      { heading: 'Platform', text: (row) => row.platform, wraps: true },
      { heading: 'Wanted waiting for trains', text: (row) => row.waitingForTrains, wraps: true },
      { heading: 'Cart reach', text: (row) => row.cartReach, wraps: true },
      { heading: 'Carts', text: (row) => row.carts },
    ],
    options: {
      keyOf: (row) => row.stationId,
      onRowPress: (row) => context.show({ kind: 'tile', tile: row.tile }),
      emptyText: 'No stations.',
    },
    rowsFor: stationRows,
  });
}

export function trainsSection(context: DebugContext): DebugSection {
  return islandTableSection<TrainRow>(context, {
    title: 'Trains',
    columns: [
      { heading: 'Train', text: (row) => row.train },
      { heading: 'Island', text: (row) => row.island },
      { heading: 'Wagons', text: (row) => row.wagons, wraps: true },
      { heading: 'Position', text: (row) => row.position, wraps: true },
      { heading: 'State', text: (row) => row.state, wraps: true },
      { heading: 'Cargo aboard (→ destination)', text: (row) => row.cargo, wraps: true },
      { heading: 'Passengers', text: (row) => row.passengers, wraps: true },
      { heading: 'Next call loads', text: (row) => row.nextLoad, wraps: true },
    ],
    options: {
      keyOf: (row) => row.trainId,
      onRowPress: (row) => context.show({ kind: 'train', trainId: row.trainId }),
      emptyText: 'No trains.',
    },
    rowsFor: trainRows,
  });
}
