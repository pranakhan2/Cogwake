// While a track, road or station tool is in use, a slim strip along the
// bottom names the tool, says in one line what to do next (with how to pan,
// until the player has built something once) and offers Done. Cost and
// warnings float beside the finger instead (DragTag), because lifting the
// finger builds. Only a plan that waits (tapped start and end, the goal
// card's suggestion, a long stretch to take up, a building, station or train
// tapped with the Remove tool) brings "Build it" (or "Take it up", "Remove it")
// and Clear.

import { button, element, replaceChildrenIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph, type GlyphName } from '../dom/glyphs';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import { planFiguresOf, type PlanFigures } from '../queries/drawingPlan';
import { nameOfRemovalTarget } from '../queries/removalTargets';
import { drawingBarText, transportToolWords } from '../text';
import { drawingHelpLine, rememberHelpSeen } from './drawingHelp';
import type { DrawingToolKind, TransportToolController } from './TransportToolController';

const toolGlyphs: Readonly<Record<DrawingToolKind, GlyphName>> = {
  drawTrack: 'track',
  placeStation: 'train',
  drawRoad: 'road',
  removeTrack: 'eraser',
  removeRoad: 'eraser',
  remove: 'eraser',
};

export class DrawingBar implements LivePart {
  readonly element = element('section', 'panel drawing-bar');
  private readonly icon = element('span', 'drawing-bar__icon');
  private readonly title = element('strong', 'drawing-bar__title');
  private readonly message = element('p', 'drawing-bar__message');
  private readonly clearButton: HTMLButtonElement;
  private readonly buildButton: HTMLButtonElement;

  constructor(
    private readonly context: InterfaceContext,
    private readonly tools: TransportToolController,
  ) {
    shieldMapFromPointerEvents(this.element);
    this.element.dataset.testid = 'drawing-bar';
    this.element.setAttribute('role', 'status');
    const doneButton = button('action-button drawing-bar__done', [glyph('check'), drawingBarText.done], () => tools.putAway());
    doneButton.dataset.testid = 'drawing-done';
    this.clearButton = button('action-button drawing-bar__clear', [glyph('close'), drawingBarText.clear], () => tools.cancel());
    this.clearButton.dataset.testid = 'drawing-clear';
    this.buildButton = button('action-button is-primary drawing-bar__build', drawingBarText.build, () => tools.build());
    this.buildButton.dataset.testid = 'drawing-build';
    this.element.append(this.icon, element('div', 'drawing-bar__text', this.title, this.message), this.clearButton, this.buildButton, doneButton);
    this.element.hidden = true;
    tools.changed.add(() => this.refresh());
    tools.commandFinished.add(({ result }) => {
      if (result.done) {
        rememberHelpSeen();
      }
    });
  }

  refresh(): void {
    const tool = this.tools.activeTool;
    setVisible(this.element, tool !== null);
    if (tool === null) {
      return;
    }
    const preview = this.tools.preview;
    const figures = preview === null ? null : planFiguresOf(this.context.session.state, this.context.session.gameData, preview);
    replaceChildrenIfChanged(this.icon, tool, () => [glyph(toolGlyphs[tool])]);
    setTextIfChanged(this.title, transportToolWords[tool].inUse);
    setTextIfChanged(this.message, this.nextStepLine(tool, figures));
    const isChoosingEnd = preview !== null && 'stage' in preview && preview.stage === 'choosingEnd';
    setVisible(this.buildButton, figures?.isWaiting === true);
    setTextIfChanged(this.buildButton, this.buildButtonWords());
    this.buildButton.disabled = figures === null || !figures.willBuild;
    setVisible(this.clearButton, figures?.isWaiting === true || isChoosingEnd);
  }

  /** "Remove it" for a tapped thing, "Take it up" for a stretch, else "Build it". */
  private buildButtonWords(): string {
    const previewTool = this.tools.preview?.tool;
    if (previewTool === 'remove') {
      return drawingBarText.removeIt;
    }
    return previewTool === 'removeTrack' || previewTool === 'removeRoad' ? drawingBarText.takeUp : drawingBarText.build;
  }

  /** What to do next: pick an end, build what waits, or (until something is built) how drawing and panning work. */
  private nextStepLine(tool: DrawingToolKind, figures: PlanFigures | null): string {
    const preview = this.tools.preview;
    if (preview !== null && 'stage' in preview && preview.stage === 'choosingEnd') {
      return drawingBarText.chooseEnd;
    }
    if (preview?.tool === 'remove') {
      return drawingBarText.waitingPicked(nameOfRemovalTarget(this.context.session.state, this.context.session.gameData, preview.target));
    }
    if (figures?.isWaiting === true) {
      return preview?.tool === 'removeTrack' || preview?.tool === 'removeRoad' ? drawingBarText.waitingRemoval(figures.lengthTiles ?? 0) : drawingBarText.waitingToBuild;
    }
    const help = drawingHelpLine(tool);
    return help === '' ? transportToolWords[tool].howTo : help;
  }
}
