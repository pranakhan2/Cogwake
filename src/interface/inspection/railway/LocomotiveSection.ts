// The part of the train inspector about its engine: which locomotive it has
// and, once the island can make steel, a steel one to fit in its place, with
// the cost shown first.

import { isBuildingUnlocked, mostWagonsFor, previewSteelLocomotive, type LoopTrain, type LoopTrainId } from '../../../simulation';
import { button, element, setTextIfChanged } from '../../dom/elements';
import { refusalWords } from '../../feedback/refusalWords';
import type { InterfaceContext } from '../../InterfaceContext';
import { amountsAsList, describeAmounts } from '../../queries/affordability';
import { trainText } from '../../text';
import { inspectorSection, StatusLine } from '../Inspector';

export class LocomotiveSection {
  readonly element: HTMLElement;
  private readonly description = element('p', 'inspector-text');
  private readonly offer = new StatusLine();
  private readonly fit: HTMLButtonElement;

  constructor(
    private readonly context: InterfaceContext,
    trainId: LoopTrainId,
  ) {
    this.fit = button('action-button', trainText.fitSteelLocomotive, () => context.session.submit({ kind: 'fitSteelLocomotive', trainId }));
    this.fit.dataset.testid = 'fit-steel-locomotive';
    this.element = inspectorSection(trainText.locomotive, this.description, this.offer.element, this.fit);
  }

  refresh(train: LoopTrain): void {
    const { state, gameData } = this.context.session;
    const settings = gameData.railway;
    const isSteel = train.hasSteelLocomotive === true;
    // Before there is any steel to be had, there is only one kind of engine and nothing to say about it.
    this.element.hidden = !isSteel && !isBuildingUnlocked(state, gameData, 'steelworks');
    const describe = isSteel ? trainText.steelLocomotive : trainText.ordinaryLocomotive;
    setTextIfChanged(this.description, describe(mostWagonsFor(train, settings)));
    this.offer.element.hidden = isSteel;
    this.fit.hidden = isSteel;
    const { cost, refusal } = previewSteelLocomotive(state, gameData, train.id);
    this.fit.disabled = refusal !== null;
    if (refusal === null) {
      const costWords = describeAmounts(amountsAsList(cost, gameData), gameData);
      this.offer.set(trainText.steelLocomotiveOffer(costWords, settings.track.trains.steelLocomotive.maximumWagons));
    } else {
      this.offer.set(refusalWords(refusal, gameData), 'warning');
    }
  }
}
