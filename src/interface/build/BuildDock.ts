// The build dock: a dark, riveted plate of seven round brass buttons (Rails,
// Roads, Harvest, Mines, Works, Town, Sea), each opening a small tray of that category's
// cards (see BuildTray). One tray is open at a time; tapping its button
// again, tapping the map or pressing Escape closes it. The button whose tray
// holds the goal card's next step glints. Each tray remembers the item last
// used from it: a quick second tap on its button takes that item up again.
// While something is in hand the dock folds down to one chip (ActiveItemChip).
// Set apart at the plate's end, Remove takes up the Remove tool in one tap.

import { storehousesOnIsland } from '../../simulation';
import { makeOnlyThisTabbable, focusNeighbourFor } from '../dom/arrowKeyFocus';
import { element, setVisible } from '../dom/elements';
import { shieldMapFromPointerEvents } from '../dom/pointerShield';
import type { InterfaceContext, LivePart } from '../InterfaceContext';
import { islandName, viewedIslandId } from '../queries/islandOverview';
import { buildMenuText, placementText, toolCardText } from '../text';
import type { TransportToolController } from '../transport/TransportToolController';
import { ActiveItemChip, itemInHand } from './ActiveItemChip';
import { buildCategoryIds, buildItemKey, type BuildCategoryId } from './buildCatalogue';
import { describeBuildCategories, type BuildCategoryState, type BuildItemState } from './buildItemStates';
import { BuildTray } from './BuildTray';
import { createCategoryButton, refreshCategoryButton } from './categoryButton';
import { createRemoveButton } from './removeButton';
import { takeUpBuildItem } from './takeUpBuildItem';

/** A second tap on an open category this soon after the first takes up its remembered item instead of closing. */
const quickSecondTapMilliseconds = 450;

export class BuildDock implements LivePart {
  readonly element = element('div', 'build-dock-area');
  /** The plate of category buttons; the first-run hint points at it. */
  readonly dock = element('div', 'build-dock dock-plate');
  private readonly categoryButtons: HTMLButtonElement[];
  /** The category buttons and Remove, in the order the arrow keys walk them. */
  private readonly dockButtons: HTMLButtonElement[];
  private readonly tray: BuildTray;
  private readonly chip: ActiveItemChip;
  private readonly rememberedKeys = new Map<BuildCategoryId, string>();
  private categories: readonly BuildCategoryState[] = [];
  private openCategory: BuildCategoryId | null = null;
  private lastOpenedCategory: BuildCategoryId | null = null;
  private openedAt = 0;
  private isOpeningByKeyboard = false;

  constructor(
    private readonly context: InterfaceContext,
    private readonly tools: TransportToolController,
  ) {
    shieldMapFromPointerEvents(this.dock);
    this.dock.dataset.testid = 'build-dock';
    this.dock.setAttribute('role', 'toolbar');
    this.dock.setAttribute('aria-label', buildMenuText.title);
    this.categoryButtons = buildCategoryIds.map((category) => createCategoryButton(category, () => this.pressCategory(category)));
    this.dockButtons = [...this.categoryButtons, createRemoveButton(() => this.takeUpRemoveTool())];
    makeOnlyThisTabbable(this.dockButtons, this.dockButtons[0] ?? this.dock);
    this.dock.append(...this.dockButtons);
    this.listenToTheKeyboard();
    this.tray = new BuildTray(context.session.gameData, (itemState) => this.choose(itemState), () => this.close());
    this.chip = new ActiveItemChip(context, () => this.open(this.categoryOfItemInHand()));
    this.element.append(this.dock, this.chip.element, this.tray.element);

    const interaction = context.session.interaction;
    interaction.modeChanged.add(() => this.refresh());
    tools.changed.add(() => this.refresh());
    // The tray and the inspection panel would crowd a phone screen, so selecting something closes the tray.
    interaction.selectionChanged.add(() => {
      if (interaction.selection !== null) {
        this.close();
      }
    });
    window.addEventListener('pointerdown', (event) => this.closeOnATapElsewhere(event), { capture: true });
  }

  get isOpen(): boolean {
    return this.openCategory !== null;
  }

  /** Opens a category's tray: the one asked for, else the one with the next step, else the last one opened. */
  open(category?: BuildCategoryId): void {
    const chosen = category ?? this.categories.find((each) => each.holdsNextStep)?.id ?? this.lastOpenedCategory ?? 'rails';
    this.tools.putAway();
    this.context.session.interaction.returnToBrowsing();
    this.context.session.interaction.select(null);
    this.openCategory = chosen;
    this.lastOpenedCategory = chosen;
    this.openedAt = performance.now();
    this.refresh();
    this.unfoldFromItsButton(chosen);
    if (this.isOpeningByKeyboard) {
      this.tray.focusLikeliestCard();
    }
  }

  close(): void {
    if (this.openCategory === null) {
      return;
    }
    const closedCategory = this.openCategory;
    const hadFocus = this.tray.element.contains(document.activeElement);
    this.openCategory = null;
    this.refresh();
    if (hadFocus) {
      this.buttonFor(closedCategory)?.focus();
    }
  }

  refresh(): void {
    const session = this.context.session;
    const inHand = itemInHand(this.context);
    const isBrowsing = inHand === null && session.interaction.mode.kind === 'browsing';
    if (!isBrowsing) {
      this.openCategory = null;
    }
    this.categories = describeBuildCategories({
      state: session.state,
      data: session.gameData,
      islandId: viewedIslandId(session),
      suggestion: this.context.guide.advice.action,
      canDrawOnMap: this.tools.isAvailable,
    });
    for (const category of this.categories) {
      const categoryButton = this.buttonFor(category.id);
      if (categoryButton !== undefined) {
        refreshCategoryButton(categoryButton, category, category.id === this.openCategory);
      }
    }
    setVisible(this.dock, isBrowsing);
    this.chip.show(inHand);
    const openCategory = this.categories.find((category) => category.id === this.openCategory);
    if (openCategory === undefined) {
      this.tray.hide();
    } else {
      this.tray.show(openCategory, this.rememberedKeys.get(openCategory.id) ?? null, this.islandNote());
    }
  }

  private pressCategory(category: BuildCategoryId): void {
    if (this.openCategory !== category) {
      this.open(category);
    } else if (performance.now() - this.openedAt < quickSecondTapMilliseconds && this.rememberedKeys.has(category)) {
      this.takeUpRemembered(category);
    } else {
      this.close();
    }
    this.isOpeningByKeyboard = false;
  }

  /** Remove is a map tool like the others, so the map must be able to draw; otherwise say why. */
  private takeUpRemoveTool(): void {
    this.close();
    if (!this.tools.isAvailable) {
      this.context.toasts.show(toolCardText.needsWorldView, 'refusal');
      return;
    }
    this.tools.use('remove');
  }

  private takeUpRemembered(category: BuildCategoryId): void {
    const remembered = this.rememberedKeys.get(category);
    const itemState = this.categories.find((each) => each.id === category)?.items.find((item) => item.key === remembered);
    if (itemState !== undefined) {
      this.choose(itemState);
    }
  }

  private choose(itemState: BuildItemState): void {
    const category = this.categories.find((each) => each.items.some((item) => item.key === itemState.key))?.id;
    if (takeUpBuildItem(this.context, itemState) && category !== undefined) {
      this.rememberedKeys.set(category, itemState.key);
    }
    this.refresh();
  }

  private categoryOfItemInHand(): BuildCategoryId | undefined {
    const inHand = itemInHand(this.context);
    const key = inHand === null ? null : buildItemKey(inHand);
    return this.categories.find((category) => category.items.some((item) => item.key === key))?.id;
  }

  /** A note above the cards on an island with nowhere to store goods: everything there is paid for by ship. */
  private islandNote(): string | null {
    const { state, gameData } = this.context.session;
    const islandId = viewedIslandId(this.context.session);
    return storehousesOnIsland(state, gameData, islandId).length > 0 ? null : placementText.noStoresYet(islandName(state, islandId));
  }

  private unfoldFromItsButton(category: BuildCategoryId): void {
    const buttonBox = this.buttonFor(category)?.getBoundingClientRect();
    const trayBox = this.tray.element.getBoundingClientRect();
    if (buttonBox !== undefined) {
      this.tray.unfoldFrom(buttonBox.left + buttonBox.width / 2 - trayBox.left, buttonBox.top + buttonBox.height / 2 - trayBox.top);
    }
  }

  private closeOnATapElsewhere(event: PointerEvent): void {
    if (this.isOpen && event.target instanceof Node && !this.element.contains(event.target)) {
      this.close();
    }
  }

  private listenToTheKeyboard(): void {
    this.dock.addEventListener('keydown', (event) => {
      if (focusNeighbourFor(event, this.dockButtons, 1)) {
        event.preventDefault();
      } else if (event.key === 'Enter' || event.key === ' ') {
        this.isOpeningByKeyboard = true;
      }
    });
    this.dock.addEventListener('focusin', (event) => {
      if (event.target instanceof HTMLButtonElement) {
        makeOnlyThisTabbable(this.dockButtons, event.target);
      }
    });
  }

  private buttonFor(category: BuildCategoryId): HTMLButtonElement | undefined {
    return this.categoryButtons.find((categoryButton) => categoryButton.dataset.category === category);
  }
}
