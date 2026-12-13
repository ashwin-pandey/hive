import { describe, it, expect, afterEach } from 'vitest';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { openSse, parseSseFrames } from '../helpers/sse-client';

describe('parseSseFrames', () => {
  it('parses retry, comment and event frames; keeps an incomplete tail as rest', () => {
    const text = 'retry: 3000\n\n: connected 0\n\nid: 5\nevent: run.created\ndata: {"a":1}\n\n: ping\n\nid: 6\nevent: x';
    const r = parseSseFrames(text);
    expect(r.frames).toEqual([
      { id: null, event: null, data: null, comment: null, retry: '3000' },
      { id: null, event: null, data: null, comment: 'connected 0', retry: null },
      { id: '5', event: 'run.created', data: '{"a":1}', comment: null, retry: null },
      { id: null, event: null, data: null, comment: 'ping', retry: null },
    ]);
    expect(r.rest).toBe('id: 6\nevent: x');
  });
  it('an error frame has event "error" and no id; multiple data lines join with a newline', () => {
    const r = parseSseFrames('event: error\ndata: {"code":"replay_too_large"}\n\ndata: a\ndata: b\n\n');
    expect(r.frames[0]).toEqual({ id: null, event: 'error', data: '{"code":"replay_too_large"}', comment: null, retry: null });
    expect(r.frames[1]?.data).toBe('a\nb');
    expect(r.rest).toBe('');
  });
  it('empty text gives no frames', () => {
    expect(parseSseFrames('')).toEqual({ frames: [], rest: '' });
  });
});

describe('openSse', () => {
  let srv: Server | null = null;
  let res: ServerResponse | null = null;
  let closed = false;
  afterEach(async () => { srv?.closeAllConnections(); await new Promise<void>((r) => (srv ? srv.close(() => r()) : r())); srv = null; res = null; closed = false; });
  async function serve(handler: (path: string, headers: Record<string, unknown>, r: ServerResponse) => void): Promise<number> {
    srv = createServer((req, r) => { res = r; r.on('close', () => { closed = true; }); handler(req.url ?? '', req.headers, r); });
    await new Promise<void>((ok) => srv!.listen(0, '127.0.0.1', ok));
    return (srv!.address() as AddressInfo).port;
  }

  it('returns status and headers, collects frames as they arrive and waitFor resolves on a predicate', async () => {
    const port = await serve((_p, _h, r) => { r.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' }); r.write('retry: 3000\n\n'); });
    const c = await openSse({ port, path: '/s?after=1', headers: { 'Last-Event-ID': '9' } });
    expect(c.status).toBe(200);
    expect(c.headers['content-type']).toBe('text/event-stream; charset=utf-8');
    await c.waitFor((f) => f.length >= 1);
    res!.write('id: 2\nevent: k\ndata: {}\n\n');
    const frames = await c.waitFor((f) => f.length >= 2);
    expect(frames[1]).toMatchObject({ id: '2', event: 'k', data: '{}' });
    expect(c.raw()).toBe('retry: 3000\n\nid: 2\nevent: k\ndata: {}\n\n');
    c.close();
  });
  it('sends the request path and headers', async () => {
    let seen: { path: string; last: unknown } | null = null;
    const port = await serve((p, h, r) => { seen = { path: p, last: h['last-event-id'] }; r.writeHead(200); r.end('retry: 1\n\n'); });
    const c = await openSse({ port, path: '/v1/events/stream?after=3', headers: { 'Last-Event-ID': '7' } });
    await c.waitEnd();
    expect(seen).toEqual({ path: '/v1/events/stream?after=3', last: '7' });
  });
  it('a non-200 answer resolves with its status and body text', async () => {
    const port = await serve((_p, _h, r) => { r.writeHead(401, { 'Content-Type': 'application/problem+json' }); r.end('{"code":"unauthorized"}'); });
    const c = await openSse({ port, path: '/s' });
    expect(c.status).toBe(401);
    await c.waitEnd();
    expect(c.raw()).toBe('{"code":"unauthorized"}');
  });
  it('close() aborts the connection so the server sees it close', async () => {
    const port = await serve((_p, _h, r) => { r.writeHead(200); r.write(': hi\n\n'); });
    const c = await openSse({ port, path: '/s' });
    await c.waitFor((f) => f.length >= 1);
    c.close();
    for (let i = 0; i < 100 && !closed; i++) await new Promise((r) => setTimeout(r, 20));
    expect(closed).toBe(true);
  });
  it('waitFor rejects after the timeout when the predicate never holds', async () => {
    const port = await serve((_p, _h, r) => { r.writeHead(200); r.write(': hi\n\n'); });
    const c = await openSse({ port, path: '/s' });
    await expect(c.waitFor((f) => f.length >= 5, 200)).rejects.toThrow('waitFor timed out');
    c.close();
  });
});
