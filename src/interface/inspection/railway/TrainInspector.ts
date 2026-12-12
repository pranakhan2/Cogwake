// The inspector for one train: what it is doing, what it carries and for
// where, its passengers, where its time goes, its wagons (changed with the
// cost or refund shown first) and its orders. It can be sent to the sheds
// for a full refund.

import type { ResourceKind } from '../../../game-data';
import {
  cargoCapacityOf,
  findTrain,
  passengerCapacityOf,
  previewTrainRefit,
  trainTimeShares,
  type Train,
  type TrainId,
  type TrainTimeShares,
} from '../../../simulation';
import { button, element, setTextIfChanged } from '../../dom/elements';
import { glyph } from '../../dom/glyphs';
import { refusalWords } from '../../feedback/refusalWords';
import type { InterfaceContext } from '../../InterfaceContext';
import { amountsAsList, describeAmounts } from '../../queries/affordability';
import { stationName, trainName } from '../../queries/names';
import { railwayPanelTile } from '../../queries/railwayFigures';
import { confirmationText, trainText } from '../../text';
import { inspectorActions, inspectorSection, InspectorHeading, StatusLine, type Inspector } from '../Inspector';
import { StorageRows } from '../StorageRows';
import { trainActivityWords } from './railwayLists';
import { TrainOrdersSection } from './TrainOrdersSection';
import { countWagons, WagonChooser } from './WagonChooser';

const shareOrder: readonly (keyof TrainTimeShares)[] = ['moving', 'atStations', 'behindAnotherTrain', 'atJunctions', 'atEndOfLine'];

export class TrainInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading = new InspectorHeading(glyph('train'));
  private readonly cargo: StorageRows;
  private readonly hold = element('p', 'inspector-footnote');
  private readonly passengers = element('p', 'inspector-text');
  private readonly timeSpent = element('p', 'inspector-text');
  private readonly wagons: WagonChooser;
  private readonly refit = new StatusLine();
  private readonly applyWagons: HTMLButtonElement;
  private readonly orders: TrainOrdersSection;
  private shownWagonsKey = '';

  constructor(
    private readonly context: InterfaceContext,
    private readonly trainId: TrainId,
  ) {
    const data = context.session.gameData;
    this.cargo = new StorageRows(data, trainText.empty);
    this.wagons = new WagonChooser(data, { goodsWagons: 0, carriages: 0 }, () => this.showRefit());
    this.applyWagons = button('action-button', trainText.applyWagons, () => this.submitWagons());
    this.applyWagons.dataset.testid = 'apply-wagons';
    this.orders = new TrainOrdersSection(context);
    this.element = element(
      'div',
      'inspector train-inspector',
      this.heading.element,
      inspectorSection(trainText.cargoAboard, this.cargo.element, this.hold),
      inspectorSection(trainText.passengers, this.passengers),
      inspectorSection(trainText.wagons, this.wagons.element, this.refit.element, this.applyWagons),
      this.orders.element,
      inspectorSection(trainText.timeSpent, this.timeSpent),
    );
    this.element.dataset.testid = 'train-inspector';
    this.actions = inspectorActions([
      { label: trainText.railway, glyph: 'loop', style: 'plain', testId: 'open-railway', onPress: () => this.openRailway() },
      { label: trainText.removeTrain, glyph: 'demolish', style: 'destructive', testId: 'remove-train', onPress: () => void this.confirmRemoval() },
    ]);
  }

  refresh(): boolean {
    const { state, gameData } = this.context.session;
    const found = findTrain(state, this.trainId);
    if (found === null) {
      return false;
    }
    const { train, railway } = found;
    this.heading.set(trainName(train.id), trainActivityWords(state, train));
    this.cargo.update(
      train.cargo.map((load) => ({ resource: load.resource as ResourceKind, amount: load.amount, capacity: null, note: trainText.cargoDestination(stationName(state, load.destinationStationId)) })),
    );
    const aboard = train.cargo.reduce((total, load) => total + load.amount, 0);
    setTextIfChanged(this.hold, trainText.holdLoad(Math.round(aboard), cargoCapacityOf(train, gameData.railway)));
    const seats = passengerCapacityOf(train, gameData.railway);
    setTextIfChanged(this.passengers, seats === 0 ? trainText.noSeats : trainText.passengerCount(train.passengerWorkerIds.length, seats));
    setTextIfChanged(this.timeSpent, timeSpentWords(train));
    this.resetWagonsWhenTheyChange(train);
    this.orders.update(railway, train);
    return true;
  }

  private resetWagonsWhenTheyChange(train: Train): void {
    const key = train.wagons.join(',');
    if (key !== this.shownWagonsKey) {
      this.shownWagonsKey = key;
      this.wagons.reset(countWagons(train.wagons));
    }
    this.showRefit();
  }

  private showRefit(): void {
    const { state, gameData } = this.context.session;
    const isUnchanged = this.wagons.wagons.join(',') === this.shownWagonsKey;
    const preview = previewTrainRefit(state, gameData, this.trainId, this.wagons.wagons);
    const extra = describeAmounts(amountsAsList(preview.extraCost, gameData), gameData);
    const refund = describeAmounts(amountsAsList(preview.refund, gameData), gameData);
    this.refit.element.hidden = isUnchanged;
    if (preview.refusal !== null) {
      this.refit.set(refusalWords(preview.refusal, gameData), 'warning');
    } else {
      this.refit.set(trainText.refitCost(extra, refund));
    }
    this.applyWagons.hidden = isUnchanged;
    this.applyWagons.disabled = preview.refusal !== null;
  }

  private submitWagons(): void {
    this.context.session.submit({ kind: 'setTrainWagons', trainId: this.trainId, wagons: this.wagons.wagons });
  }

  private openRailway(): void {
    const { session } = this.context;
    const found = findTrain(session.state, this.trainId);
    const tile = found === null ? null : railwayPanelTile(found.railway);
    if (tile !== null) {
      session.interaction.select({ kind: 'tile', tile });
    }
  }

  private async confirmRemoval(): Promise<void> {
    const confirmed = await this.context.modals.confirm({
      title: trainText.removeTitle,
      body: trainText.removeBody,
      confirmLabel: trainText.removeConfirm,
      cancelLabel: confirmationText.cancel,
      isDestructive: true,
    });
    if (confirmed) {
      this.context.session.submit({ kind: 'removeTrain', trainId: this.trainId });
    }
  }
}

/** "62% moving, 30% at stations, …", leaving out what it never does. */
function timeSpentWords(train: Train): string {
  const shares = trainTimeShares(train);
  const parts = shareOrder.filter((key) => shares[key] >= 0.01).map((key) => `${Math.round(shares[key] * 100)}% ${trainText.shares[key]}`);
  return parts.length === 0 ? trainText.notRunYet : parts.join(', ');
}
