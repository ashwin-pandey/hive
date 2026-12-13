import { describe, it, expect } from 'vitest';
import { createFakeClock, FAKE_T0 } from '../../src/testing/fake-clock';
import { createFakeRng } from '../../src/testing/fake-rng';
import { createFakeLog } from '../../src/testing/fake-log';

describe('createFakeClock', () => {
  it('starts at 1800000000000 wall time and 0 monotonic time', () => {
    const c = createFakeClock();
    expect(FAKE_T0).toBe(1800000000000);
    expect(c.now()).toBe(1800000000000);
    expect(c.mono()).toBe(0);
  });
  it('advance moves both clocks, setNow moves only the wall clock', () => {
    const c = createFakeClock(1000);
    c.advance(500);
    expect(c.now()).toBe(1500);
    expect(c.mono()).toBe(500);
    c.setNow(9000);
    expect(c.now()).toBe(9000);
    expect(c.mono()).toBe(500);
  });
});

describe('createFakeRng', () => {
  it('counts up: 0, 1, 2 ... each reduced modulo maxExclusive', () => {
    const r = createFakeRng();
    expect([r.nextInt(32), r.nextInt(32), r.nextInt(2), r.nextInt(5)]).toEqual([0, 1, 0, 3]);
  });
  it('uses the given start value', () => {
    expect(createFakeRng(31).nextInt(32)).toBe(31);
    expect(createFakeRng(31).nextInt(10)).toBe(1);
  });
});

describe('createFakeLog', () => {
  it('records lines and finds them by message', () => {
    const l = createFakeLog();
    l.info('tick.gap', { gap_ms: 5 });
    l.warn('tick.gap', { gap_ms: 6 });
    l.error('job.error');
    l.debug('x');
    expect(l.lines.length).toBe(4);
    expect(l.lines[0]).toEqual({ level: 'info', msg: 'tick.gap', fields: { gap_ms: 5 } });
    expect(l.lines[2]).toEqual({ level: 'error', msg: 'job.error', fields: {} });
    expect(l.find('tick.gap').map((x) => x.level)).toEqual(['info', 'warn']);
    expect(l.find('nothing')).toEqual([]);
  });
});
