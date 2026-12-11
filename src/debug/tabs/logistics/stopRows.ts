// One row per station and per storehouse for the logistics tab: what is
// waiting there, what is kept back for the consumers around a stop (and so
// will not be loaded), and what the next train will load there.

import type { GameData, ResourceKind } from '../../../game-data';
import type { Building, GameState } from '../../../simulation';
import { formatAmount } from '../../movements/formatMovement';
import {
  consumersServedBy,
  consumerTargetAtStop,
  hasStorehouseAccess,
  receivingPlaceOf,
  resourcesShippedFrom,
  stockAtStop,
  storehousesServedBy,
  trainLinesStoppingAt,
} from '../../state/simulationQueries';
import { buildingLabel, buildingsOf, islandNameOf, isStorehouseKind, shortId, storageCapacityOf, storageOf } from '../../state/stateAccess';
import { storageText } from '../buildings/buildingRows';
import { plannedLoadsAt } from './plannedLoading';

export interface StopRow {
  readonly buildingId: string;
  readonly station: string;
  readonly island: string;
  readonly lines: string;
  readonly receivingPlace: string;
  readonly platform: string;
  readonly keptForConsumers: string;
  readonly nextTrainLoads: string;
}

export function stopRows(state: GameState, data: GameData, islandFilter: string): StopRow[] {
  return buildingsOf(state)
    .filter((building) => building.kind === 'station' && (islandFilter === 'all' || building.islandId === islandFilter))
    .map((station) => stopRow(state, data, station));
}

function stopRow(state: GameState, data: GameData, station: Building): StopRow {
  const lines = trainLinesStoppingAt(state, station.id);
  return {
    buildingId: station.id,
    station: buildingLabel(station),
    island: islandNameOf(state, station.islandId),
    lines: lines.length === 0 ? 'none (collects nothing)' : lines.map((line) => shortId(line.id)).join(' '),
    receivingPlace: hasStorehouseAccess(state, data, station)
      ? `storehouses ${receivingPlaceOf(state, data, station).map((place) => shortId(place.id)).join(' ')}`
      : 'own platform (no storehouse in reach)',
    platform: storageText(storageOf(station), storageCapacityOf(data, station)),
    keptForConsumers: keptForConsumersText(state, data, station),
    nextTrainLoads: lines
      .flatMap((line) => {
        const stopIndex = line.stopStationIds.indexOf(station.id);
        const directions = (['towardsLastStop', 'towardsFirstStop'] as const).filter((direction) =>
          direction === 'towardsLastStop' ? stopIndex < line.stopStationIds.length - 1 : stopIndex > 0,
        );
        return directions.map((direction) => {
          const loads = plannedLoadsAt(state, data, line, stopIndex, direction);
          const what = loads.length === 0 ? 'nothing' : loads.map((load) => `${formatAmount(load.amount)} ${load.resource} → ${shortId(load.destinationStationId)}`).join(', ');
          return `${shortId(line.id)} ${direction === 'towardsLastStop' ? '→' : '←'}: ${what}`;
        });
      })
      .join('; ') || '—',
  };
}

/**
 * Per resource with consumers: the stop's stock against its consumer target,
 * and who the consumers are. Stock up to the target never leaves the stop.
 */
function keptForConsumersText(state: GameState, data: GameData, station: Building): string {
  const parts = data.resourceKinds.flatMap((resource: ResourceKind) => {
    const target = consumerTargetAtStop(state, data, station, resource);
    if (target <= 0) {
      return [];
    }
    const stock = stockAtStop(state, data, station, resource);
    const consumers = consumersServedBy(state, data, station, resource).map((consumer) => shortId(consumer.id));
    return [`${resource} ${formatAmount(stock)}/${formatAmount(target)} for ${consumers.join(' ')}`];
  });
  return parts.join('; ') || 'nothing (no consumers in reach)';
}

export interface StorehouseRow {
  readonly buildingId: string;
  readonly storehouse: string;
  readonly island: string;
  readonly contents: string;
  readonly servingStops: string;
  readonly shipsLoadHere: string;
}

export function storehouseRows(state: GameState, data: GameData, islandFilter: string): StorehouseRow[] {
  const stations = buildingsOf(state).filter((building) => building.kind === 'station');
  return buildingsOf(state)
    .filter((building) => isStorehouseKind(data, building) && (islandFilter === 'all' || building.islandId === islandFilter))
    .map((storehouse) => {
      const stops = stations.filter((station) => storehousesServedBy(state, data, station).some((served) => served.id === storehouse.id));
      const shipped = storehouse.kind === 'harbour' ? resourcesShippedFrom(state, storehouse.id) : [];
      return {
        buildingId: storehouse.id,
        storehouse: buildingLabel(storehouse),
        island: islandNameOf(state, storehouse.islandId),
        contents: storageText(storageOf(storehouse), storageCapacityOf(data, storehouse)),
        servingStops: stops.length === 0 ? 'no station in reach' : stops.map((station) => shortId(station.id)).join(' '),
        shipsLoadHere: storehouse.kind !== 'harbour' ? '—' : shipped.length === 0 ? 'nothing (no manifest from here)' : shipped.join(', '),
      };
    });
}
