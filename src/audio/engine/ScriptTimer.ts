// Adds up the script time sound spends, second by second, so the debug window
// and the browser check can show its whole cost to the frame budget.

export class ScriptTimer {
  private millisecondsThisSecond = 0;
  private secondStartedAt = performance.now();
  private lastWholeSecond = 0;

  /** Runs the work and counts the time it took. */
  measure(work: () => void): void {
    const startedAt = performance.now();
    work();
    const finishedAt = performance.now();
    this.millisecondsThisSecond += finishedAt - startedAt;
    if (finishedAt - this.secondStartedAt >= 1000) {
      this.lastWholeSecond = (this.millisecondsThisSecond * 1000) / (finishedAt - this.secondStartedAt);
      this.millisecondsThisSecond = 0;
      this.secondStartedAt = finishedAt;
    }
  }

  /** Script milliseconds spent per second of real time, over the last whole second measured. */
  get millisecondsPerSecond(): number {
    return this.lastWholeSecond;
  }
}
