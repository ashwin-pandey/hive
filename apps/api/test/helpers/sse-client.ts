import { request } from 'node:http';

export interface SseFrame {
  id: string | null;
  event: string | null;
  data: string | null;
  comment: string | null;
  retry: string | null;
}

export interface SseConnection {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  frames: SseFrame[];
  raw(): string;
  waitFor(pred: (frames: SseFrame[]) => boolean, timeoutMs?: number): Promise<SseFrame[]>;
  waitEnd(timeoutMs?: number): Promise<void>;
  close(): void;
}

function fieldValue(line: string, colon: number): string {
  const v = line.slice(colon + 1);
  return v.startsWith(' ') ? v.slice(1) : v;
}

function parseBlock(block: string): SseFrame {
  const frame: SseFrame = { id: null, event: null, data: null, comment: null, retry: null };
  const dataLines: string[] = [];
  for (const line of block.split('\n')) {
    if (line === '') continue;
    if (line.startsWith(':')) {
      frame.comment = fieldValue(line, 0);
      continue;
    }
    const colon = line.indexOf(':');
    const name = colon === -1 ? line : line.slice(0, colon);
    const value = colon === -1 ? '' : fieldValue(line, colon);
    if (name === 'id') frame.id = value;
    else if (name === 'event') frame.event = value;
    else if (name === 'retry') frame.retry = value;
    else if (name === 'data') dataLines.push(value);
  }
  if (dataLines.length > 0) frame.data = dataLines.join('\n');
  return frame;
}

export function parseSseFrames(text: string): { frames: SseFrame[]; rest: string } {
  const frames: SseFrame[] = [];
  let rest = text;
  let idx = rest.indexOf('\n\n');
  while (idx !== -1) {
    frames.push(parseBlock(rest.slice(0, idx)));
    rest = rest.slice(idx + 2);
    idx = rest.indexOf('\n\n');
  }
  return { frames, rest };
}

export function openSse(o: { port: number; path: string; headers?: Record<string, string> }): Promise<SseConnection> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: o.port, path: o.path, method: 'GET', headers: o.headers });
    let gotResponse = false;
    req.on('error', (err) => {
      if (!gotResponse) reject(err);
    });
    req.on('response', (res) => {
      gotResponse = true;
      res.setEncoding('utf8');
      const frames: SseFrame[] = [];
      let rawText = '';
      let pending = '';
      let ended = false;
      const listeners = new Set<() => void>();
      const notify = (): void => {
        for (const l of [...listeners]) l();
      };
      const markEnded = (): void => {
        if (ended) return;
        ended = true;
        notify();
      };
      res.on('data', (chunk: string) => {
        rawText += chunk;
        pending += chunk;
        const parsed = parseSseFrames(pending);
        pending = parsed.rest;
        frames.push(...parsed.frames);
        notify();
      });
      res.on('end', markEnded);
      res.on('close', markEnded);
      res.on('error', markEnded);

      const conn: SseConnection = {
        status: res.statusCode ?? 0,
        headers: res.headers,
        frames,
        raw: () => rawText,
        waitFor(pred, timeoutMs = 5000) {
          return new Promise<SseFrame[]>((ok, fail) => {
            const cleanup = (): void => {
              clearTimeout(timer);
              listeners.delete(check);
            };
            const check = (): void => {
              if (pred(frames)) {
                cleanup();
                ok(frames);
              } else if (ended) {
                cleanup();
                fail(new Error('waitFor ended before the predicate held'));
              }
            };
            const timer = setTimeout(() => {
              cleanup();
              fail(new Error('waitFor timed out'));
            }, timeoutMs);
            listeners.add(check);
            check();
          });
        },
        waitEnd(timeoutMs = 5000) {
          return new Promise<void>((ok, fail) => {
            if (ended) {
              ok();
              return;
            }
            const cleanup = (): void => {
              clearTimeout(timer);
              listeners.delete(check);
            };
            const check = (): void => {
              if (ended) {
                cleanup();
                ok();
              }
            };
            const timer = setTimeout(() => {
              cleanup();
              fail(new Error('waitEnd timed out'));
            }, timeoutMs);
            listeners.add(check);
          });
        },
        close() {
          req.destroy();
          res.destroy();
        },
      };
      resolve(conn);
    });
    req.end();
  });
}
