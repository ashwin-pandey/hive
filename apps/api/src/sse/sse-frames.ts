// SSE frame formatters. Byte-exact per docs/foundation/sse-spec.md section 3.
// Every frame uses `\n` line endings and ends with a blank line.

export const frameRetry = (): string => 'retry: 3000\n\n';

export const frameConnected = (newestId: number): string => `: connected ${newestId}\n\n`;

export const framePing = (): string => ': ping\n\n';

export const frameBye = (): string => ': bye\n\n';

// JSON.stringify never emits a raw newline, so the data line is always single-line.
export const frameEvent = (event: { id: number; kind: string }): string =>
  `id: ${event.id}\nevent: ${event.kind}\ndata: ${JSON.stringify(event)}\n\n`;

// Stream error: no `id:` line, no `event: message`.
export const frameReplayTooLarge = (newestId: number): string =>
  'event: error\ndata: '
  + JSON.stringify({
    code: 'replay_too_large',
    message: 'more than 5000 events missed; reload snapshots and reconnect with newest_id',
    newest_id: newestId,
  })
  + '\n\n';
