// The logistics tab's cart sections: every storehouse and station that keeps
// carts, with how many are idle, and every cart with its job and trip.

import type { DebugContext } from '../../DebugContext';
import type { DebugSection } from '../DebugSection';
import { islandTableSection } from '../islandTableSection';
import { cartHubRows, cartRows, type CartHubRow, type CartRow } from './cartRows';

export function cartHubsSection(context: DebugContext): DebugSection {
  return islandTableSection<CartHubRow>(context, {
    title: 'Cart hubs',
    columns: [
      { heading: 'Hub', text: (row) => row.hub },
      { heading: 'Island', text: (row) => row.island },
      { heading: 'Carts', text: (row) => row.carts },
      { heading: 'Reach', text: (row) => row.reach },
      { heading: 'Producer output waiting in reach', text: (row) => row.outputWaiting, wraps: true },
    ],
    options: {
      keyOf: (row) => row.hubId,
      onRowPress: (row) => context.show({ kind: 'tile', tile: row.tile }),
      emptyText: 'No storehouses or stations.',
    },
    rowsFor: cartHubRows,
  });
}

export function cartsSection(context: DebugContext): DebugSection {
  return islandTableSection<CartRow>(context, {
    title: 'Carts',
    columns: [
      { heading: 'Cart', text: (row) => row.cart },
      { heading: 'Job', text: (row) => row.job, wraps: true },
      { heading: 'Load', text: (row) => row.load },
      { heading: 'From → to', text: (row) => row.route, wraps: true },
      { heading: 'State', text: (row) => row.state, wraps: true },
    ],
    options: {
      keyOf: (row) => row.cartId,
      onRowPress: (row) => context.show({ kind: 'tile', tile: row.tile }),
      emptyText: 'No carts yet: storehouses and stations get theirs on the first tick.',
    },
    rowsFor: (state, _data, islandFilter) => cartRows(state, islandFilter),
  });
}
