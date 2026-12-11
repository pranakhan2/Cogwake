// A minimal typed event: listeners subscribe with `add` and are called on
// every `emit`. Lets the presentation and interface hear about changes
// without knowing about each other.

export type Listener<Value> = (value: Value) => void;

export class Signal<Value = void> {
  private readonly listeners = new Set<Listener<Value>>();

  /** Subscribes and returns a function that unsubscribes again. */
  add(listener: Listener<Value>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(value: Value): void {
    for (const listener of this.listeners) {
      listener(value);
    }
  }
}
