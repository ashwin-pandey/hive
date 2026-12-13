export type Listener = (e: { data?: string; lastEventId?: string }) => void;

export class FakeEventSource {
  static instances: FakeEventSource[] = [];
  static reset(): void {
    FakeEventSource.instances = [];
  }
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSED = 2;
  readyState = 0;
  closed = false;
  private listeners = new Map<string, Listener[]>();
  constructor(public url: string) {
    FakeEventSource.instances.push(this);
  }
  addEventListener(type: string, fn: Listener): void {
    const list = this.listeners.get(type) ?? [];
    list.push(fn);
    this.listeners.set(type, list);
  }
  close(): void {
    this.closed = true;
    this.readyState = 2;
  }
  listenerTypes(): string[] {
    return [...this.listeners.keys()];
  }
  emit(type: string, data?: string): void {
    for (const fn of this.listeners.get(type) ?? []) fn(data === undefined ? {} : { data });
  }
  emitOpen(): void {
    this.readyState = 1;
    this.emit('open');
  }
  /** A named event frame: type is the row kind, data is JSON of the row. */
  emitRow(row: { kind: string }): void {
    this.emit(row.kind, JSON.stringify(row));
  }
  /** Transport error (no data). readyState 0 = browser will retry; pass 2 to simulate a refused connection. */
  emitTransportError(readyState: 0 | 2 = 0): void {
    this.readyState = readyState;
    this.emit('error');
  }
  /** A stream error frame (`event: error` with data). */
  emitStreamError(data: unknown): void {
    this.emit('error', JSON.stringify(data));
  }
}
