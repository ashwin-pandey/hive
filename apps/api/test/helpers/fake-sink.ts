/** A StreamSink that records chunks. Set `sink.block = true` to make write() return false (backpressure); call sink.drain() to release. */
export function createFakeSink() {
  const sink = {
    chunks: [] as string[],
    block: false,
    ended: false,
    destroyed: false,
    drainCb: null as null | (() => void),
    write(chunk: string): boolean { sink.chunks.push(chunk); return !sink.block; },
    onDrain(cb: () => void): void { sink.drainCb = cb; },
    destroy(): void { sink.destroyed = true; },
    end(): void { sink.ended = true; },
    drain(): void { sink.block = false; const cb = sink.drainCb; sink.drainCb = null; cb?.(); },
    text(): string { return sink.chunks.join(''); },
  };
  return sink;
}
