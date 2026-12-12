// One row per sea route for the logistics tab: where the ship is, which way
// it is going, what it is doing, what is aboard, the manifests both ways,
// and what makes goods go round in circles.

import type { GameData, ResourceAmounts, ResourceKind } from '../../../game-data';
import type { GameState, SeaRoute } from '../../../simulation';
import { formatAmount } from '../../movements/formatMovement';
import { buildingWithId, seaRoutesOf, shortId, storageCapacityOf } from '../../state/stateAccess';

export interface SeaRouteRow {
  readonly seaRouteId: string;
  readonly route: string;
  readonly position: string;
  readonly state: string;
  readonly hold: string;
  readonly manifests: string;
  readonly warning: string;
}

export function seaRouteRows(state: GameState, data: GameData): SeaRouteRow[] {
  return seaRoutesOf(state).map((route) => seaRouteRow(state, data, route));
}

function seaRouteRow(state: GameState, data: GameData, route: SeaRoute): SeaRouteRow {
  const ship = route.ship;
  const pathLength = Math.max(0, route.waterPath.length - 1);
  const towardsId = ship.travelDirection === 'outbound' ? route.destinationHarbourId : route.originHarbourId;
  return {
    seaRouteId: route.id,
    route: `${shortId(route.id)}: ${shortId(route.originHarbourId)} ⇄ ${shortId(route.destinationHarbourId)}`,
    position: `${ship.distanceAlongPathTiles.toFixed(1)}/${pathLength} tiles from origin`,
    state:
      ship.dockedAt === null
        ? `at sea, ${ship.travelDirection} to ${shortId(towardsId)}`
        : `docked at ${shortId(ship.dockedAt.harbourId)}, leaves ${ship.travelDirection} to ${shortId(towardsId)} in ${ship.dockedAt.secondsUntilDeparture.toFixed(1)}s`,
    hold: amountsText(ship.cargo) + ` (bound for ${shortId(towardsId)})`,
    manifests: `out [${route.manifests.outbound.join(', ') || 'nothing'}], back [${route.manifests.return.join(', ') || 'nothing'}]`,
    warning: seaRouteWarnings(state, data, route).join('; ') || '—',
  };
}

/**
 * The problems that make goods go round in circles: goods left in the hold
 * while docked (the harbour was full, so they sail back), and a resource
 * named in both directions' manifests.
 */
function seaRouteWarnings(state: GameState, data: GameData, route: SeaRoute): string[] {
  const warnings: string[] = [];
  const ship = route.ship;
  const docked = buildingWithId(state, ship.dockedAt?.harbourId);
  // A ship loads only as it leaves, so anything in the hold while docked is what the harbour had no room for.
  const leftOver = (Object.entries(ship.cargo) as Array<[ResourceKind, number]>).filter(([, amount]) => amount > 0);
  if (docked !== null && leftOver.length > 0) {
    const capacity = storageCapacityOf(data, docked);
    warnings.push(`${leftOver.map(([resource, amount]) => `${formatAmount(amount)} ${resource}`).join(', ')} not unloaded (harbour holds max ${capacity} each) — sails back`);
  }
  const both = route.manifests.outbound.filter((resource) => route.manifests.return.includes(resource));
  if (both.length > 0) {
    warnings.push(`${both.join(', ')} switched on in both directions, so goods may sail round in a loop`);
  }
  return warnings;
}

export function amountsText(amounts: ResourceAmounts): string {
  const held = (Object.entries(amounts) as Array<[ResourceKind, number]>).filter(([, amount]) => amount > 1e-6);
  return held.length === 0 ? 'empty' : held.map(([resource, amount]) => `${formatAmount(amount)} ${resource}`).join(', ');
}
