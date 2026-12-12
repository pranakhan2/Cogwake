// A train's orders: what it carries (passengers, goods or both), whether it
// runs up branches, which stations it skips, and per station which goods it
// must load, must not load or must leave aboard. Trains sort their own cargo;
// these are overrides for players who want them, tucked away until opened.

import type { GameData, ResourceKind } from '../../../game-data';
import type { Railway, RailwayStationId, StationCargoOrders, Train, TrainOverrides, TrainService } from '../../../simulation';
import { button, element, replaceChildrenIfChanged } from '../../dom/elements';
import type { InterfaceContext } from '../../InterfaceContext';
import { stationName } from '../../queries/names';
import { trainText } from '../../text';

type CargoOrder = 'automatic' | 'mustLoad' | 'mustNotLoad' | 'leaveAboard';
const cargoOrderCycle: readonly CargoOrder[] = ['automatic', 'mustLoad', 'mustNotLoad', 'leaveAboard'];
const services: readonly TrainService[] = ['passengersAndFreight', 'freightOnly', 'passengersOnly'];
const noOrders: StationCargoOrders = { mustLoad: [], mustNotLoad: [], leaveAboard: [] };

export class TrainOrdersSection {
  readonly element: HTMLElement;
  private readonly service = element('div', 'choice-row');
  private readonly branches = element('div', 'choice-row');
  private readonly branchesBlock: HTMLElement;
  private readonly stops = element('div', 'chip-row');
  private readonly cargoOrders = element('div', 'cargo-orders');

  constructor(private readonly context: InterfaceContext) {
    this.branchesBlock = element('div', 'orders-block', element('h4', 'orders-block__label', trainText.servesBranches), this.branches);
    this.element = element(
      'details',
      'inspector-section train-orders',
      element('summary', 'train-orders__summary', trainText.orders),
      element('p', 'inspector-footnote', trainText.ordersNote),
      element('div', 'orders-block', element('h4', 'orders-block__label', trainText.service), this.service),
      this.branchesBlock,
      element('div', 'orders-block', element('h4', 'orders-block__label', trainText.stopsAt), element('p', 'inspector-footnote', trainText.stopsAtNote), this.stops),
      element('div', 'orders-block', element('p', 'inspector-footnote', trainText.cargoOrderNote), this.cargoOrders),
    );
    this.element.dataset.testid = 'train-orders';
  }

  update(railway: Railway, train: Train): void {
    const { state, gameData } = this.context.session;
    const overrides = train.overrides;
    const stations = Object.values(railway.stations);
    replaceChildrenIfChanged(this.service, overrides.service, () =>
      services.map((service) => this.choice(trainText.serviceNames[service], overrides.service === service, () => this.submit(train, { ...overrides, service }))),
    );
    this.branchesBlock.hidden = Object.keys(railway.branches).length === 0;
    replaceChildrenIfChanged(this.branches, String(overrides.servesBranches), () =>
      [true, false].map((serves) =>
        this.choice(serves ? trainText.yes : trainText.no, overrides.servesBranches === serves, () => this.submit(train, { ...overrides, servesBranches: serves })),
      ),
    );
    const stopsKey = stations.map((station) => `${station.id}:${overrides.skippedStationIds.includes(station.id)}`).join(',');
    replaceChildrenIfChanged(this.stops, stopsKey, () =>
      stations.map((station) => {
        const isSkipped = overrides.skippedStationIds.includes(station.id);
        const label = isSkipped ? `${stationName(state, station.id)} · ${trainText.skipped}` : stationName(state, station.id);
        const chip = this.choice(label, !isSkipped, () => this.submit(train, { ...overrides, skippedStationIds: toggled(overrides.skippedStationIds, station.id) }));
        chip.classList.toggle('is-skipped', isSkipped);
        return chip;
      }),
    );
    replaceChildrenIfChanged(this.cargoOrders, `${stations.map((station) => station.id).join(',')}|${JSON.stringify(overrides.stationCargoOrders)}`, () =>
      stations.map((station) => this.cargoOrderRow(gameData, train, station.id, stationName(state, station.id))),
    );
  }

  private cargoOrderRow(data: GameData, train: Train, stationId: RailwayStationId, name: string): HTMLElement {
    const orders = train.overrides.stationCargoOrders[stationId] ?? noOrders;
    const chips = data.resourceKinds.map((resource) => {
      const order = orderFor(orders, resource);
      const chip = button(`order-chip order-chip--${order}`, `${data.resources[resource].displayName} · ${trainText.orderNames[order]}`, () => {
        const next = cargoOrderCycle[(cargoOrderCycle.indexOf(order) + 1) % cargoOrderCycle.length] ?? 'automatic';
        const stationCargoOrders = { ...train.overrides.stationCargoOrders, [stationId]: withOrder(orders, resource, next) };
        this.submit(train, { ...train.overrides, stationCargoOrders });
      });
      return chip;
    });
    return element('div', 'cargo-order-row', element('span', 'cargo-order-row__station', trainText.cargoOrders(name)), element('div', 'chip-row', ...chips));
  }

  private choice(label: string, isChosen: boolean, onPress: () => void): HTMLButtonElement {
    const choice = button('choice-button', label, onPress);
    choice.classList.toggle('is-chosen', isChosen);
    return choice;
  }

  private submit(train: Train, overrides: TrainOverrides): void {
    this.context.session.submit({ kind: 'setTrainOverrides', trainId: train.id, overrides });
  }
}

function toggled(ids: readonly RailwayStationId[], id: RailwayStationId): RailwayStationId[] {
  return ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
}

function orderFor(orders: StationCargoOrders, resource: ResourceKind): CargoOrder {
  if (orders.mustLoad.includes(resource)) {
    return 'mustLoad';
  }
  if (orders.mustNotLoad.includes(resource)) {
    return 'mustNotLoad';
  }
  return orders.leaveAboard.includes(resource) ? 'leaveAboard' : 'automatic';
}

function withOrder(orders: StationCargoOrders, resource: ResourceKind, order: CargoOrder): StationCargoOrders {
  const without = (list: readonly ResourceKind[]) => list.filter((other) => other !== resource);
  return {
    mustLoad: order === 'mustLoad' ? [...without(orders.mustLoad), resource] : without(orders.mustLoad),
    mustNotLoad: order === 'mustNotLoad' ? [...without(orders.mustNotLoad), resource] : without(orders.mustNotLoad),
    leaveAboard: order === 'leaveAboard' ? [...without(orders.leaveAboard), resource] : without(orders.leaveAboard),
  };
}
