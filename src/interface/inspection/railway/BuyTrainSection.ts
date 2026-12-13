// Buying a train from the railway panel: choose its wagons, see what it
// costs (and what is short), and buy it. The new train comes onto the track
// near the first station and opened in the inspector. A note says the island's first
// train comes free with the loop, until it has come.

import type { ResourceKind } from '../../../game-data';
import { hasFirstLoopTrainBeenGranted, previewTrainPurchase, type IslandId, type LoopRailway } from '../../../simulation';
import { costChips, costChipsKey } from '../../dom/costChips';
import { button, element, replaceChildrenIfChanged, setTextIfChanged } from '../../dom/elements';
import { glyph } from '../../dom/glyphs';
import { refusalWords } from '../../feedback/refusalWords';
import type { InterfaceContext } from '../../InterfaceContext';
import { railwayPanelText } from '../../text';
import { inspectorSection } from '../Inspector';
import { WagonChooser } from './WagonChooser';

/** A goods wagon and a carriage: goods and people from the start. */
const firstChoice = { goodsWagons: 1, carriages: 1 };

export class BuyTrainSection {
  readonly element: HTMLElement;
  private readonly chooser: WagonChooser;
  private readonly cost = element('div', 'cost-chips');
  private readonly refusal = element('p', 'status-line status-line--warning');
  private readonly freeTrainNote = element('p', 'inspector-footnote');
  private readonly buy: HTMLButtonElement;

  constructor(
    private readonly context: InterfaceContext,
    private readonly islandId: IslandId,
  ) {
    this.chooser = new WagonChooser(context.session.gameData, firstChoice, () => this.refresh());
    this.buy = button('action-button is-primary', [glyph('train'), railwayPanelText.buy], () => this.buyTrain());
    this.buy.dataset.testid = 'buy-train';
    setTextIfChanged(this.freeTrainNote, railwayPanelText.firstTrainComesWithLoop);
    this.element = inspectorSection(railwayPanelText.buyTrain, this.freeTrainNote, this.chooser.element, this.cost, this.refusal, this.buy);
    this.element.dataset.testid = 'buy-train-section';
  }

  refresh(): void {
    const { state, gameData } = this.context.session;
    const preview = previewTrainPurchase(state, gameData, this.islandId, this.chooser.wagons);
    const missing = preview.refusal?.reason === 'cannotAfford' ? preview.refusal.missingResources : {};
    const shortOf = new Set(Object.keys(missing) as ResourceKind[]);
    replaceChildrenIfChanged(this.cost, costChipsKey(preview.cost, shortOf), () => costChips(preview.cost, gameData, shortOf));
    this.refusal.hidden = preview.refusal === null;
    setTextIfChanged(this.refusal, preview.refusal === null ? '' : refusalWords(preview.refusal, gameData));
    this.buy.disabled = preview.refusal !== null;
    this.freeTrainNote.hidden = hasFirstLoopTrainBeenGranted(state.railways[this.islandId]);
  }

  private buyTrain(): void {
    const { session } = this.context;
    const railway: LoopRailway | undefined = session.state.railways[this.islandId];
    const [firstStation] = Object.values(railway?.stations ?? {});
    const result = session.submit({ kind: 'buyTrain', islandId: this.islandId, wagons: this.chooser.wagons, nearTile: firstStation?.tile ?? null });
    if (result.succeeded && result.createdId !== null) {
      session.interaction.select({ kind: 'train', trainId: result.createdId });
    }
  }
}
