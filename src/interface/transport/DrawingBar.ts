// While a track or road tool is in use, a compact bar along the bottom shows
// the live plan as the player drags: length, cost (or refund), bridges,
// climbs, lap time and build time, and the first reason it cannot be done,
// in the foreman's words. Finger-sized buttons build or drop what is
// pending; Done puts the tool away. Until the player has built something
// once, a line says how drawing and panning work.

import type { GameData } from '../../game-data';
import { costChips, costChipsKey } from '../dom/costChips';
import { button, element, replaceChildrenIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph, type GlyphName } from '../dom/glyphs';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import { planFiguresOf, type PlanFigures, type TrainRun } from '../queries/drawingPlan';
import { drawingBarText, transportToolWords } from '../text';
import { drawingHelpLine, rememberHelpSeen } from './drawingHelp';
import type { DrawingToolKind, TransportToolController } from './TransportToolController';

const toolGlyphs: Readonly<Record<DrawingToolKind, GlyphName>> = {
  drawTrack: 'track',
  placeStation: 'train',
  drawRoad: 'road',
  removeTrack: 'eraser',
  removeRoad: 'eraser',
};

export class DrawingBar implements LivePart {
  readonly element = element('section', 'panel drawing-bar');
  private readonly icon = element('span', 'drawing-bar__icon');
  private readonly title = element('strong', 'drawing-bar__title');
  private readonly figures = element('div', 'drawing-bar__figures');
  private readonly message = element('p', 'drawing-bar__message');
  private readonly help = element('p', 'drawing-bar__help');
  private readonly cancelButton: HTMLButtonElement;
  private readonly confirmButton: HTMLButtonElement;

  constructor(
    private readonly context: InterfaceContext,
    private readonly tools: TransportToolController,
  ) {
    shieldMapFromPointerEvents(this.element);
    this.element.dataset.testid = 'drawing-bar';
    this.element.setAttribute('role', 'status');
    const doneButton = button('action-button drawing-bar__done', [glyph('check'), drawingBarText.done], () => tools.putAway());
    doneButton.dataset.testid = 'drawing-done';
    this.cancelButton = button('action-button drawing-bar__cancel', [glyph('close'), drawingBarText.cancel], () => tools.cancel());
    this.cancelButton.dataset.testid = 'drawing-cancel';
    this.confirmButton = button('action-button is-primary drawing-bar__confirm', drawingBarText.confirm, () => this.confirm());
    this.confirmButton.dataset.testid = 'drawing-confirm';
    this.element.append(
      element('div', 'drawing-bar__header', this.icon, this.title, doneButton),
      this.figures,
      this.message,
      this.help,
      element('div', 'drawing-bar__actions', this.cancelButton, this.confirmButton),
    );
    this.element.hidden = true;
    tools.changed.add(() => this.refresh());
  }

  refresh(): void {
    const tool = this.tools.activeTool;
    setVisible(this.element, tool !== null);
    if (tool === null) {
      return;
    }
    const { state, gameData } = this.context.session;
    const preview = this.tools.preview;
    const figures = preview === null ? null : planFiguresOf(state, gameData, preview);
    replaceChildrenIfChanged(this.icon, tool, () => [glyph(toolGlyphs[tool])]);
    setTextIfChanged(this.title, transportToolWords[tool].inUse);
    this.showFigures(figures, gameData);
    const refused = figures?.refusal ?? null;
    setTextIfChanged(this.message, refused ?? statusLine(tool, figures));
    this.message.classList.toggle('is-refused', refused !== null);
    const helpLine = drawingHelpLine(tool);
    setVisible(this.help, helpLine !== '');
    setTextIfChanged(this.help, helpLine);
    this.showActions(tool, figures);
  }

  private showFigures(figures: PlanFigures | null, data: GameData): void {
    const key = figures === null ? 'none' : JSON.stringify(figures);
    replaceChildrenIfChanged(this.figures, key, () => (figures === null ? [] : figureChips(figures, data)));
    setVisible(this.figures, figures !== null);
  }

  private showActions(tool: DrawingToolKind, figures: PlanFigures | null): void {
    const placesByTapping = tool === 'placeStation';
    const isRemoval = tool === 'removeTrack' || tool === 'removeRoad';
    const hasPending = figures !== null && figures.isPending;
    setVisible(this.cancelButton, !placesByTapping);
    setVisible(this.confirmButton, !placesByTapping);
    setTextIfChanged(this.confirmButton, isRemoval ? drawingBarText.confirmRemoval : drawingBarText.confirm);
    this.cancelButton.disabled = figures === null;
    this.confirmButton.disabled = !hasPending || figures.refusal !== null || figures.lengthTiles === 0;
  }

  private confirm(): void {
    rememberHelpSeen();
    this.tools.confirm();
  }
}

/** What to say when nothing is wrong: how to start, or what the plan does and what comes next. */
function statusLine(tool: DrawingToolKind, figures: PlanFigures | null): string {
  if (figures === null) {
    return transportToolWords[tool].howTo;
  }
  switch (tool) {
    case 'drawTrack':
      return [
        figures.closesLoop ? drawingBarText.closesLoop : figures.startsBranch ? drawingBarText.startsBranch : '',
        figures.isPending ? drawingBarText.pendingReady : drawingBarText.readyToConfirm,
      ]
        .filter((line) => line !== '')
        .join(' ');
    case 'drawRoad':
      return figures.isPending ? drawingBarText.pendingReady : drawingBarText.readyToConfirm;
    case 'removeTrack':
    case 'removeRoad':
      return figures.lengthTiles === 0 ? drawingBarText.nothingToRemove : figures.isPending ? drawingBarText.pendingRemoval : '';
    case 'placeStation':
      return drawingBarText.stationReady;
  }
}

/** "lap 40 s", "end to end 12 s → 18 s". */
function trainRunWords(run: TrainRun): string {
  const after = Math.round(run.secondsAfter);
  const before = run.secondsBefore === null ? null : Math.round(run.secondsBefore);
  const words = run.kind === 'lap' ? drawingBarText.lap : drawingBarText.endToEnd;
  return before === null || before === after ? words(after) : drawingBarText.timeChange(words(before), after);
}

function figureChips(figures: PlanFigures, data: GameData): HTMLElement[] {
  const chip = (text: string) => element('span', 'drawing-bar__figure', text);
  const chips: HTMLElement[] = [];
  if (figures.lengthTiles !== null) {
    chips.push(chip(drawingBarText.lengthTiles(figures.lengthTiles)));
  }
  if (costChipsKey(figures.cost) !== costChipsKey({})) {
    chips.push(element('span', 'drawing-bar__figure drawing-bar__cost', ...costChips(figures.cost, data)));
  }
  if (costChipsKey(figures.refund) !== costChipsKey({})) {
    chips.push(element('span', 'drawing-bar__figure drawing-bar__cost', drawingBarText.refund, ...costChips(figures.refund, data)));
  }
  if (figures.bridgeCount > 0) {
    chips.push(chip(drawingBarText.bridges(figures.bridgeCount)));
  }
  if (figures.steepestClimbLevels !== null) {
    chips.push(chip(drawingBarText.steepestClimb(figures.steepestClimbLevels)));
  }
  if (figures.levelCrossingCount > 0) {
    chips.push(chip(drawingBarText.levelCrossings(figures.levelCrossingCount)));
  }
  if (figures.trainRun !== null) {
    chips.push(chip(trainRunWords(figures.trainRun)));
  }
  if (figures.buildSeconds !== null) {
    chips.push(chip(drawingBarText.buildSeconds(figures.buildSeconds)));
  }
  return chips;
}
