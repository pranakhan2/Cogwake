// The small tag that floats above the finger (never under it) while a route
// is drawn or a stretch is marked for taking up: tiles and cost in resource
// chips (or what comes back, "+12 wood"), and in a few words what the route
// snaps onto. The Remove tool's tapped building, station or train gets the same tag.
// It turns amber, with the reason, when the route stops short of the finger
// or was cut back to what the island can pay for. Lifting the finger builds,
// so this is how the player reads the price before committing.

import type { TileCoordinate } from '../../simulation';
import { costChips, costChipsKey, refundChips } from '../dom/costChips';
import { element, replaceChildrenIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import type { InterfaceContext } from '../InterfaceContext';
import { planFiguresOf, type PlanFigures } from '../queries/drawingPlan';
import { dragTagText } from '../text';
import { placeBeside } from './screenAnchor';
import type { TransportToolController } from './TransportToolController';

/** Far enough above the finger's tile that a fingertip does not hide it. */
const tagOffset = { right: 0, above: 64 };

export class DragTag {
  readonly element = element('div', 'drag-tag');
  private readonly figures = element('div', 'drag-tag__figures');
  private readonly words = element('div', 'drag-tag__words');
  private anchor: TileCoordinate | null = null;

  constructor(
    private readonly context: InterfaceContext,
    private readonly tools: TransportToolController,
  ) {
    this.element.dataset.testid = 'drag-tag';
    this.element.append(this.figures, this.words);
    this.element.hidden = true;
    tools.changed.add(() => this.refresh());
    context.session.frameAdvanced.add(() => this.follow());
  }

  refresh(): void {
    const preview = this.tools.preview;
    const figures = preview === null ? null : planFiguresOf(this.context.session.state, this.context.session.gameData, preview);
    this.anchor = preview === null ? null : preview.tool === 'placeStation' ? preview.tile : preview.finger;
    const isShown = figures !== null && this.anchor !== null && hasSomethingToSay(figures);
    setVisible(this.element, isShown);
    if (!isShown || figures === null) {
      return;
    }
    replaceChildrenIfChanged(this.figures, JSON.stringify([figures.lengthTiles, costChipsKey(figures.cost), costChipsKey(figures.refund)]), () => this.figureChildren(figures));
    setTextIfChanged(this.words, figures.warning ?? figures.snapWords ?? '');
    setVisible(this.words, (figures.warning ?? figures.snapWords) !== null);
    this.element.classList.toggle('is-warning', figures.warning !== null);
    this.follow();
  }

  private follow(): void {
    if (this.element.hidden || this.anchor === null) {
      return;
    }
    const point = this.tools.tileOnScreen(this.anchor);
    if (point !== null) {
      placeBeside(this.element, point, tagOffset);
    }
  }

  private figureChildren(figures: PlanFigures): HTMLElement[] {
    const { gameData } = this.context.session;
    const children: HTMLElement[] = [];
    if (figures.lengthTiles !== null && figures.lengthTiles > 0) {
      children.push(element('span', 'drag-tag__tiles', dragTagText.tiles(figures.lengthTiles)));
    }
    children.push(...costChips(figures.cost, gameData));
    children.push(...refundChips(figures.refund, gameData));
    return children;
  }
}

function hasSomethingToSay(figures: PlanFigures): boolean {
  const nothing = costChipsKey({});
  return (figures.lengthTiles ?? 0) > 0 || figures.warning !== null || costChipsKey(figures.cost) !== nothing || costChipsKey(figures.refund) !== nothing;
}
