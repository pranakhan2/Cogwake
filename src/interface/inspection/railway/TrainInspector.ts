// The inspector for one train: what it is doing, what it carries and for
// where, its passengers, where its time goes, and its wagons (changed with
// the cost or refund shown first) and its locomotive. Trains route themselves, so it has no
// orders to give. It can be sent to the sheds for a full refund.

import { findTrain, loopTrainCapacity, mostWagonsFor, previewTrainRefit, type LoopTrain, type LoopTrainId, type LoopTrainTimeSpent } from '../../../simulation';
import { button, element, setTextIfChanged } from '../../dom/elements';
import { glyph } from '../../dom/glyphs';
import { refusalWords } from '../../feedback/refusalWords';
import type { InterfaceContext } from '../../InterfaceContext';
import { amountsAsList, describeAmounts } from '../../queries/affordability';
import { stationName, trainName } from '../../queries/names';
import { railwayPanelTile } from '../../queries/railwayFigures';
import { trainActivityWords } from '../../queries/trainWords';
import { confirmationText, trainText } from '../../text';
import { inspectorActions, inspectorSection, InspectorHeading, StatusLine, type Inspector } from '../Inspector';
import { StorageRows } from '../StorageRows';
import { LocomotiveSection } from './LocomotiveSection';
import { countWagons, WagonChooser } from './WagonChooser';

/** Each share of the train's time, with the tally it is read from. */
const shareSeconds: readonly [keyof typeof trainText.shares, keyof LoopTrainTimeSpent][] = [
  ['moving', 'movingSeconds'],
  ['atStations', 'atStationSeconds'],
  ['waiting', 'waitingSeconds'],
  ['resting', 'restingSeconds'],
];

export class TrainInspector implements Inspector {
  readonly element: HTMLElement;
  readonly actions: HTMLElement;
  private readonly heading = new InspectorHeading(glyph('train'));
  private readonly cargo: StorageRows;
  private readonly hold = element('p', 'inspector-footnote');
  private readonly passengers = element('p', 'inspector-text');
  private readonly timeSpent = element('p', 'inspector-text');
  private readonly wagons: WagonChooser;
  private readonly locomotive: LocomotiveSection;
  private readonly refit = new StatusLine();
  private readonly applyWagons: HTMLButtonElement;
  private shownWagonsKey = '';

  constructor(
    private readonly context: InterfaceContext,
    private readonly trainId: LoopTrainId,
  ) {
    const data = context.session.gameData;
    this.cargo = new StorageRows(data, trainText.empty);
    this.wagons = new WagonChooser(data, { goodsWagons: 0, carriages: 0 }, () => this.showRefit());
    this.locomotive = new LocomotiveSection(context, trainId);
    this.applyWagons = button('action-button', trainText.applyWagons, () => this.submitWagons());
    this.applyWagons.dataset.testid = 'apply-wagons';
    this.element = element(
      'div',
      'inspector train-inspector',
      this.heading.element,
      inspectorSection(trainText.cargoAboard, this.cargo.element, this.hold),
      inspectorSection(trainText.passengers, this.passengers),
      inspectorSection(trainText.wagons, this.wagons.element, this.refit.element, this.applyWagons),
      this.locomotive.element,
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
    const { train, isOnTheWay } = found;
    this.heading.set(trainName(train.id), trainActivityWords(state, gameData, train, isOnTheWay));
    this.cargo.update(
      train.goods.map((load) => ({
        resource: load.resource,
        amount: load.amount,
        capacity: null,
        note: load.toStationId === null ? '' : trainText.cargoDestination(stationName(state, load.toStationId)),
      })),
    );
    const capacity = loopTrainCapacity(train, gameData.railway);
    const aboard = train.goods.reduce((total, load) => total + load.amount, 0);
    setTextIfChanged(this.hold, trainText.holdLoad(Math.round(aboard), capacity.goodsUnits));
    const passengers = train.passengers.reduce((total, group) => total + group.count, 0);
    setTextIfChanged(this.passengers, capacity.seats === 0 ? trainText.noSeats : trainText.passengerCount(passengers, capacity.seats));
    setTextIfChanged(this.timeSpent, timeSpentWords(train));
    this.locomotive.refresh(train);
    this.wagons.setMostWagons(mostWagonsFor(train, gameData.railway));
    this.resetWagonsWhenTheyChange(train);
    return true;
  }

  private resetWagonsWhenTheyChange(train: LoopTrain): void {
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
function timeSpentWords(train: LoopTrain): string {
  const totalSeconds = shareSeconds.reduce((total, [, tally]) => total + train.timeSpent[tally], 0);
  if (totalSeconds <= 0) {
    return trainText.notRunYet;
  }
  const parts = shareSeconds
    .map(([share, tally]) => ({ share, fraction: train.timeSpent[tally] / totalSeconds }))
    .filter((part) => part.fraction >= 0.01)
    .map((part) => `${Math.round(part.fraction * 100)}% ${trainText.shares[part.share]}`);
  return parts.join(', ');
}
