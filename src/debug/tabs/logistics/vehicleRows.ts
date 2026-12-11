// One row per train line and per sea route for the logistics tab: where the
// vehicle is, which way it is going, what it is doing, what is aboard and for
// where, and what it will load next.

import type { GameData, ResourceAmounts, ResourceKind } from '../../../game-data';
import type { GameState, SeaRoute } from '../../../simulation';
import { formatAmount } from '../../movements/formatMovement';
import { storageCapacityOf, buildingWithId, seaRoutesOf, shortId, trainLinesOf } from '../../state/stateAccess';
import { stopDistancesAlongRoute } from '../../state/simulationQueries';
import { nextDepartureOf, plannedLoadsAt } from './plannedLoading';

export interface TrainLineRow {
  readonly trainLineId: string;
  readonly line: string;
  readonly stops: string;
  readonly position: string;
  readonly state: string;
  readonly cargo: string;
  readonly passengers: string;
  readonly nextLoad: string;
}

export function trainLineRows(state: GameState, data: GameData): TrainLineRow[] {
  return trainLinesOf(state).map((line) => {
    const train = line.train;
    const distances = stopDistancesAlongRoute(state, line);
    const routeLength = distances[distances.length - 1] ?? 0;
    const departure = nextDepartureOf(state, line);
    const planned = departure === null ? [] : plannedLoadsAt(state, data, line, departure.stopIndex, departure.direction);
    return {
      trainLineId: line.id,
      line: shortId(line.id),
      stops: line.stopStationIds.map(shortId).join(' – '),
      position: `${train.distanceAlongRouteTiles.toFixed(1)}/${routeLength.toFixed(0)} tiles, ${train.travelDirection === 'towardsLastStop' ? '→ last stop' : '← first stop'}`,
      state:
        train.stoppedAt === null
          ? `moving to ${departure === null ? '?' : shortId(departure.stationId)}`
          : `loading at ${shortId(train.stoppedAt.stationId)}, leaves in ${train.stoppedAt.secondsUntilDeparture.toFixed(1)}s`,
      cargo: train.cargo.length === 0 ? 'empty' : train.cargo.map((load) => `${formatAmount(load.amount)} ${load.resource} → ${shortId(load.destinationStationId)}`).join(', '),
      passengers: train.passengerWorkerIds.length === 0 ? '—' : `${train.passengerWorkerIds.length}: ${train.passengerWorkerIds.map(shortId).join(' ')}`,
      nextLoad:
        departure === null
          ? '—'
          : `at ${shortId(departure.stationId)}: ${planned.length === 0 ? 'nothing' : planned.map((load) => `${formatAmount(load.amount)} ${load.resource} → ${shortId(load.destinationStationId)}`).join(', ')}`,
    };
  });
}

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
    warning: seaRouteWarning(state, data, route),
  };
}

/**
 * The problems that make goods go round in circles: goods left in the hold
 * while docked (the harbour was full, so they sail back), and a resource
 * named in both directions' manifests.
 */
function seaRouteWarning(state: GameState, data: GameData, route: SeaRoute): string {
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
    warnings.push(`${both.join(', ')} shipped in both directions`);
  }
  return warnings.join('; ') || '—';
}

export function amountsText(amounts: ResourceAmounts): string {
  const held = (Object.entries(amounts) as Array<[ResourceKind, number]>).filter(([, amount]) => amount > 1e-6);
  return held.length === 0 ? 'empty' : held.map(([resource, amount]) => `${formatAmount(amount)} ${resource}`).join(', ');
}
