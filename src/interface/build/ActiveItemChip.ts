// While a building is being placed, a sea route charted or a drawing tool is
// in use, the dock folds down to this one chip so the map stays clear: the
// item in hand on a brass roundel, its name, and Done. A tap on the chip
// opens its tray again, to switch to something else. While the drawing bar
// is up it carries its own Done, so the chip leaves Done to it.

import { berthOf } from '../../simulation';
import { button, element, replaceChildrenIfChanged, setAttributeIfChanged, setTextIfChanged, setVisible } from '../dom/elements';
import { glyph } from '../dom/glyphs';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext } from '../InterfaceContext';
import { buildDockText } from '../text';
import { buildItemKey, type BuildItem } from './buildCatalogue';
import { itemPicture } from './buildEmblems';
import { wordsFor } from './buildItemFigures';

export class ActiveItemChip {
  readonly element = element('div', 'build-dock__chip dock-plate');
  private readonly picture = element('span', 'build-dock__chip-picture brass-roundel');
  private readonly name = element('span', 'build-dock__chip-name');
  private readonly reopenButton: HTMLButtonElement;
  private readonly doneButton: HTMLButtonElement;

  constructor(
    private readonly context: InterfaceContext,
    /** Opens the tray the item in hand came from. */
    reopen: () => void,
  ) {
    shieldMapFromPointerEvents(this.element);
    this.element.dataset.testid = 'build-dock-chip';
    this.element.hidden = true;
    this.reopenButton = button('build-dock__chip-item', [this.picture, this.name], reopen);
    this.doneButton = button('build-dock__chip-done brass-pill', [glyph('check'), buildDockText.done], () => this.finish());
    this.doneButton.dataset.testid = 'build-dock-done';
    this.element.append(this.reopenButton, this.doneButton);
  }

  /** Shows the item in hand, or hides the chip when there is none. */
  show(item: BuildItem | null): void {
    setVisible(this.element, item !== null);
    if (item === null) {
      return;
    }
    const name = wordsFor(item, this.context.session.gameData).name;
    replaceChildrenIfChanged(this.picture, buildItemKey(item), () => [itemPicture(item)]);
    setTextIfChanged(this.name, name);
    setAttributeIfChanged(this.reopenButton, 'aria-label', buildDockText.switchFrom(name));
    setVisible(this.doneButton, this.context.transport.activeTool === null);
  }

  private finish(): void {
    this.context.transport.putAway();
    this.context.session.interaction.returnToBrowsing();
  }
}

/** The item the player has in hand right now, from the map's mode and its drawing tool. */
export function itemInHand(context: InterfaceContext): BuildItem | null {
  const mode = context.session.interaction.mode;
  if (mode.kind === 'placingBuilding') {
    return { kind: 'building', buildingKind: mode.buildingKind };
  }
  if (mode.kind === 'chartingSeaRoute') {
    const { state, gameData } = context.session;
    return { kind: 'seaRoute', vessel: berthOf(gameData, state.buildings[mode.fromHarbourId]) ?? 'steamship' };
  }
  const tool = context.transport.activeTool;
  return tool === null ? null : { kind: 'transportTool', tool };
}
