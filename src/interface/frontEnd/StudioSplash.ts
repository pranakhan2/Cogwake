// The studio splash: the Desert Stardust Studios logo on black. index.html
// draws it, with its own styles, before any script loads; this takes it
// over: when it appeared, and how it leaves (the logo dims, then the black
// lifts to reveal the title screen underneath).

/** Matches the leaving transitions in index.html: the logo's fade, then the black's (with its delay). */
const leavingMilliseconds = 1700;

export class StudioSplash {
  private constructor(private readonly element: HTMLElement) {}

  /** The splash from index.html, or null if the page has none. */
  static fromPage(): StudioSplash | null {
    const element = document.getElementById('studio-splash');
    return element === null ? null : new StudioSplash(element);
  }

  /** When the splash appeared, in `performance.now()` time. */
  get shownAt(): number {
    const recorded = Number(this.element.dataset.shownAt);
    return Number.isFinite(recorded) ? recorded : 0;
  }

  /** Settles once the logo has loaded (or failed to), so nothing else competes with it for the network first. */
  whenLogoLoaded(): Promise<void> {
    const logo = this.element.querySelector('img');
    if (logo === null || logo.complete) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      logo.addEventListener('load', () => resolve(), { once: true });
      logo.addEventListener('error', () => resolve(), { once: true });
    });
  }

  /** Fades away and removes itself; resolves once it is gone. */
  leave(): Promise<void> {
    if (this.element.hidden) {
      this.element.remove();
      return Promise.resolve();
    }
    this.element.classList.add('is-leaving');
    return new Promise((resolve) => {
      window.setTimeout(() => {
        this.element.remove();
        resolve();
      }, leavingMilliseconds);
    });
  }
}
