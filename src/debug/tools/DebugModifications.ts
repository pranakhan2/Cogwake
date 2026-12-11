// Remembers every debug tool that changed the world in this session, so the
// diagnostic report says plainly that the session was debug-modified and how.
// Kept in memory for the page's life; a save carries no mark of it.

export interface DebugModification {
  readonly tick: number;
  readonly description: string;
}

export class DebugModifications {
  private readonly made: DebugModification[] = [];

  get list(): readonly DebugModification[] {
    return this.made;
  }

  get isModified(): boolean {
    return this.made.length > 0;
  }

  note(tick: number, description: string): void {
    this.made.push({ tick, description });
  }
}
