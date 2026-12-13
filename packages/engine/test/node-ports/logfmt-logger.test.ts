import { describe, it, expect } from 'vitest';
import { createLogfmtLogger } from '../../src/node-ports/create-logfmt-logger';

const NOW = 1800000000000; // 2027-01-15T08:00:00.000Z
function make(level: 'debug' | 'info' | 'warn' | 'error' = 'info') {
  const lines: string[] = [];
  const log = createLogfmtLogger({ clock: { now: () => NOW, mono: () => 0 }, level, write: (l) => { lines.push(l); } });
  return { lines, log };
}

describe('createLogfmtLogger', () => {
  it('writes "<ISO> <LEVEL> <msg> key=value" with unquoted simple values in insertion order', () => {
    const { lines, log } = make();
    log.info('engine.start', { home: '/h', tick_ms: 1000, ok: true, none: null });
    expect(lines).toEqual([`${new Date(NOW).toISOString()} INFO engine.start home=/h tick_ms=1000 ok=true none=null`]);
  });
  it('quotes values containing space, quote, equals or newline using JSON escaping', () => {
    const { lines, log } = make();
    log.warn('tick.error', { error: 'bad thing', q: 'a"b', e: 'a=b', n: 'x\ny' });
    expect(lines[0]).toBe(`${new Date(NOW).toISOString()} WARN tick.error error="bad thing" q="a\\"b" e="a=b" n="x\\ny"`);
  });
  it('a message without fields has no trailing space', () => {
    const { lines, log } = make();
    log.error('boom');
    expect(lines[0]).toBe(`${new Date(NOW).toISOString()} ERROR boom`);
  });
  it('drops calls below the configured level', () => {
    const { lines, log } = make('warn');
    log.debug('a'); log.info('b'); log.warn('c'); log.error('d');
    expect(lines.map((l) => l.split(' ')[1])).toEqual(['WARN', 'ERROR']);
  });
  it('debug level writes everything; an empty-string value is quoted', () => {
    const { lines, log } = make('debug');
    log.debug('d', { v: '' });
    expect(lines[0]).toBe(`${new Date(NOW).toISOString()} DEBUG d v=""`);
  });
});
