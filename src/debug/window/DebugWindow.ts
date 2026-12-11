// The debug window: a title bar with the window controls, a row of tabs and
// the visible tab's sections. Only the visible tab refreshes, at its own
// interval; tabs are built the first time they are shown. Taps and drags on
// the window never reach the map.

import { shieldMapFromPointerEvents } from '../../interface/dom/pointerShield';
import type { DebugContext } from '../DebugContext';
import { DebugTab, type DebugTabDefinition } from '../tabs/DebugSection';
import { button, element, setTextIfChanged } from './dom';
import { WindowFrame } from './WindowFrame';

/** Short, so the whole title bar fits one line on a phone. */
const placementNames = { floating: 'float', dockedLeft: 'left', dockedRight: 'right', dockedBottom: 'bottom' } as const;

export class DebugWindow {
  readonly element: HTMLElement;
  private readonly frame: WindowFrame;
  private readonly tabButtons = new Map<string, HTMLButtonElement>();
  private readonly builtTabs = new Map<string, DebugTab>();
  private readonly body = element('div', 'debug-window__body');
  private readonly placementButton: HTMLButtonElement;
  private readonly seeThroughButton: HTMLButtonElement;
  private readonly collapseButton: HTMLButtonElement;
  private lastRefreshAt = 0;

  constructor(
    private readonly context: DebugContext,
    private readonly tabs: readonly DebugTabDefinition[],
    private readonly onSwitchOff: () => void,
  ) {
    const titleBar = element('div', 'debug-window__bar', element('span', 'debug-window__title', 'Debug'));
    this.placementButton = button('debug-bar-button', '', () => this.frame.cyclePlacement());
    this.seeThroughButton = button('debug-bar-button', 'Fade', () => this.frame.update({ isSeeThrough: !this.frame.layout.isSeeThrough }));
    this.collapseButton = button('debug-bar-button', '', () => this.frame.update({ isCollapsed: !this.frame.layout.isCollapsed }));
    const hideButton = button('debug-bar-button', 'Hide', () => this.frame.update({ isOpen: false }));
    const offButton = button('debug-bar-button is-off', 'Off', () => this.onSwitchOff());
    this.placementButton.title = 'Float, or dock to the left, right or bottom edge';
    this.seeThroughButton.title = 'See-through, so the map shows behind';
    this.collapseButton.title = 'Collapse to the title bar, or expand';
    hideButton.title = 'Hide the window (the DEBUG chip brings it back)';
    offButton.title = 'Switch debug mode off';
    titleBar.append(element('span', 'debug-window__controls', this.placementButton, this.seeThroughButton, this.collapseButton, hideButton, offButton));

    const tabRow = element('nav', 'debug-window__tabs');
    for (const tab of tabs) {
      const tabButton = button(
        'debug-tab-button',
        [element('span', 'debug-tab-button__title', tab.title), element('span', 'debug-tab-button__short-title', tab.shortTitle)],
        () => this.showTab(tab.id),
      );
      tabButton.title = tab.title;
      tabButton.setAttribute('role', 'tab');
      this.tabButtons.set(tab.id, tabButton);
      tabRow.append(tabButton);
    }
    this.element = element('section', 'debug-window', titleBar, tabRow, this.body);
    this.element.setAttribute('aria-label', 'Debug window');
    shieldMapFromPointerEvents(this.element);
    this.frame = new WindowFrame(this.element, titleBar, () => this.showLayout());
    this.showLayout();
  }

  get isShowing(): boolean {
    return this.frame.layout.isOpen;
  }

  open(): void {
    this.frame.update({ isOpen: true, isCollapsed: false });
  }

  toggle(): void {
    this.frame.update({ isOpen: !this.frame.layout.isOpen });
  }

  /** Called every frame; refreshes the visible tab when its interval has passed. */
  advance(now: number): void {
    const layout = this.frame.layout;
    const tab = this.builtTabs.get(layout.activeTabId);
    if (!layout.isOpen || layout.isCollapsed || tab === undefined) {
      return;
    }
    if (now - this.lastRefreshAt >= tab.definition.refreshIntervalMilliseconds) {
      this.lastRefreshAt = now;
      tab.refresh();
      this.context.frames.recordDebugWork(performance.now() - now, now);
    }
  }

  dispose(): void {
    this.frame.dispose();
    this.element.remove();
  }

  private showTab(tabId: string): void {
    this.frame.update({ activeTabId: tabId, isCollapsed: false });
  }

  private showLayout(): void {
    const layout = this.frame.layout;
    const activeId = this.tabs.some((tab) => tab.id === layout.activeTabId) ? layout.activeTabId : (this.tabs[0]?.id ?? '');
    for (const [tabId, tabButton] of this.tabButtons) {
      tabButton.setAttribute('aria-selected', String(tabId === activeId));
    }
    const tab = this.tabFor(activeId);
    if (tab !== null && this.body.firstChild !== tab.element) {
      this.body.replaceChildren(tab.element);
      this.body.scrollTop = 0;
      tab.refresh();
    }
    setTextIfChanged(this.placementButton, `Dock: ${placementNames[layout.placement]}`);
    setTextIfChanged(this.collapseButton, layout.isCollapsed ? 'Expand' : 'Shrink');
    this.seeThroughButton.setAttribute('aria-pressed', String(layout.isSeeThrough));
  }

  private tabFor(tabId: string): DebugTab | null {
    const existing = this.builtTabs.get(tabId);
    if (existing !== undefined) {
      return existing;
    }
    const definition = this.tabs.find((tab) => tab.id === tabId);
    if (definition === undefined) {
      return null;
    }
    const tab = new DebugTab(definition, this.context);
    this.builtTabs.set(tabId, tab);
    return tab;
  }
}
