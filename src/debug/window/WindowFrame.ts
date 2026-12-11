// Moves, resizes and docks the debug window's element according to its
// layout, and remembers the layout. Pointer events are used for both mouse
// and touch; each drag captures the pointer so it continues off the handle.

import { element } from './dom';
import {
  clampDockedSize,
  clampFloating,
  nextPlacement,
  readStoredLayout,
  storeLayout,
  type Viewport,
  type WindowLayout,
} from './windowLayout';

export class WindowFrame {
  private currentLayout: WindowLayout;
  private readonly resizeHandle = element('div', 'debug-window__resize');
  private readonly onWindowResize = () => this.apply();

  constructor(
    private readonly target: HTMLElement,
    titleBar: HTMLElement,
    private readonly onChange: () => void,
  ) {
    this.currentLayout = readStoredLayout(currentViewport());
    this.resizeHandle.setAttribute('aria-hidden', 'true');
    target.append(this.resizeHandle);
    this.dragToMove(titleBar);
    this.dragToResize();
    window.addEventListener('resize', this.onWindowResize);
    this.apply();
  }

  get layout(): WindowLayout {
    return this.currentLayout;
  }

  update(changes: Partial<WindowLayout>): void {
    this.currentLayout = { ...this.currentLayout, ...changes };
    storeLayout(this.currentLayout);
    this.apply();
    this.onChange();
  }

  cyclePlacement(): void {
    this.update({ placement: nextPlacement(this.currentLayout.placement), isCollapsed: false });
  }

  dispose(): void {
    window.removeEventListener('resize', this.onWindowResize);
  }

  private apply(): void {
    const layout = this.currentLayout;
    const viewport = currentViewport();
    const style = this.target.style;
    this.target.dataset.placement = layout.placement;
    this.target.hidden = !layout.isOpen;
    this.target.classList.toggle('is-collapsed', layout.isCollapsed);
    this.target.classList.toggle('is-see-through', layout.isSeeThrough);
    if (layout.placement === 'floating') {
      const rectangle = clampFloating(layout.floating, viewport);
      style.left = `${rectangle.left}px`;
      style.top = `${rectangle.top}px`;
      style.width = `${rectangle.width}px`;
      style.height = layout.isCollapsed ? '' : `${rectangle.height}px`;
    } else {
      style.left = style.top = style.width = style.height = '';
      style.setProperty('--debug-docked-size', `${clampDockedSize(layout.dockedSize, layout.placement, viewport)}px`);
    }
  }

  private dragToMove(titleBar: HTMLElement): void {
    followDrag(titleBar, (event) => !(event.target instanceof HTMLButtonElement) && this.currentLayout.placement === 'floating', (startX, startY) => {
      const start = this.currentLayout.floating;
      return (x, y) => this.update({ floating: clampFloating({ ...start, left: start.left + x - startX, top: start.top + y - startY }, currentViewport()) });
    });
  }

  private dragToResize(): void {
    followDrag(this.resizeHandle, () => true, (startX, startY) => {
      const { floating, dockedSize, placement } = this.currentLayout;
      return (x, y) => {
        const viewport = currentViewport();
        if (placement === 'floating') {
          this.update({ floating: clampFloating({ ...floating, width: floating.width + x - startX, height: floating.height + y - startY }, viewport) });
        } else {
          // The handle is on the sheet's inner edge: dragging towards the middle of the screen enlarges it.
          const growth = placement === 'dockedLeft' ? x - startX : placement === 'dockedRight' ? startX - x : startY - y;
          this.update({ dockedSize: clampDockedSize(dockedSize + growth, placement, viewport) });
        }
      };
    });
  }
}

/**
 * Calls `begin` when a drag starts on `handle` (if `accepts` the press); the
 * function it returns is called with every pointer position until release.
 */
function followDrag(
  handle: HTMLElement,
  accepts: (event: PointerEvent) => boolean,
  begin: (startX: number, startY: number) => (x: number, y: number) => void,
): void {
  handle.addEventListener('pointerdown', (event) => {
    if (!accepts(event)) {
      return;
    }
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    const moveTo = begin(event.clientX, event.clientY);
    const onMove = (moveEvent: PointerEvent) => moveTo(moveEvent.clientX, moveEvent.clientY);
    const onEnd = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  });
}

function currentViewport(): Viewport {
  return { width: window.innerWidth, height: window.innerHeight, isTouch: window.matchMedia('(pointer: coarse)').matches };
}
