import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import type { Tx } from '@orch/core/ports';
import { createTxRunner } from '../src/create-tx-runner';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function setup(file?: string) {
  const raw = new Database(file ?? ':memory:');
  raw.exec('CREATE TABLE t (x INTEGER)');
  const base = { marker: 'base' } as unknown as Omit<Tx, 'afterCommit'>;
  const tx = createTxRunner(raw, base);
  const add = (x: number) => raw.prepare('INSERT INTO t (x) VALUES (?)').run(x);
  const rows = () => raw.prepare('SELECT x FROM t ORDER BY x').all().map((r) => (r as { x: number }).x);
  return { raw, tx, add, rows };
}

describe('createTxRunner', () => {
  it('commits and returns the callback result; the callback receives the base Tx plus afterCommit', () => {
    const { tx, add, rows } = setup();
    const out = tx((t) => {
      add(1);
      expect((t as unknown as { marker: string }).marker).toBe('base');
      expect(typeof t.afterCommit).toBe('function');
      return 42;
    });
    expect(out).toBe(42);
    expect(rows()).toEqual([1]);
  });

  it('rolls back and rethrows the same error when the callback throws', () => {
    const { tx, add, rows, raw } = setup();
    const boom = new Error('boom');
    expect(() => tx(() => { add(1); throw boom; })).toThrow(boom);
    expect(rows()).toEqual([]);
    expect(raw.inTransaction).toBe(false);
  });

  it('rolls back and throws TypeError when the callback returns a Promise', async () => {
    const { tx, add, rows } = setup();
    expect(() => tx((() => { add(1); return Promise.resolve(1); }) as never)).toThrow(TypeError);
    expect(() => tx((() => Promise.resolve(1)) as never)).toThrow(/synchronous/);
    await Promise.resolve();
    expect(rows()).toEqual([]);
  });

  it('runs afterCommit callbacks after COMMIT, in registration order', () => {
    const { tx, add, raw } = setup();
    const seen: Array<[string, boolean]> = [];
    tx((t) => {
      add(1);
      t.afterCommit(() => seen.push(['a', raw.inTransaction]));
      t.afterCommit(() => seen.push(['b', raw.inTransaction]));
      expect(seen).toEqual([]);
    });
    expect(seen).toEqual([['a', false], ['b', false]]);
  });

  it('does not run afterCommit callbacks when the transaction rolls back', () => {
    const { tx } = setup();
    const seen: string[] = [];
    expect(() => tx((t) => { t.afterCommit(() => seen.push('x')); throw new Error('no'); })).toThrow('no');
    expect(seen).toEqual([]);
  });

  it('ignores an afterCommit callback that throws and still runs the next one', () => {
    const { tx } = setup();
    const seen: string[] = [];
    const out = tx((t) => {
      t.afterCommit(() => { throw new Error('hook'); });
      t.afterCommit(() => seen.push('second'));
      return 'ok';
    });
    expect(out).toBe('ok');
    expect(seen).toEqual(['second']);
  });

  it('joins a nested call to the outer transaction (one commit, hooks after the outer commit)', () => {
    const { tx, add, rows, raw } = setup();
    const seen: string[] = [];
    tx((outer) => {
      add(1);
      const inner = tx((t) => {
        expect(raw.inTransaction).toBe(true);
        add(2);
        t.afterCommit(() => seen.push('inner'));
        return 'in';
      });
      expect(inner).toBe('in');
      outer.afterCommit(() => seen.push('outer'));
      expect(seen).toEqual([]);
    });
    expect(rows()).toEqual([1, 2]);
    expect(seen).toEqual(['inner', 'outer']);
  });

  it('rolls everything back when the outer callback throws after a nested call succeeded', () => {
    const { tx, add, rows } = setup();
    const seen: string[] = [];
    expect(() => tx(() => { tx((t) => { add(2); t.afterCommit(() => seen.push('inner')); }); throw new Error('late'); })).toThrow('late');
    expect(rows()).toEqual([]);
    expect(seen).toEqual([]);
    tx(() => add(3));
    expect(rows()).toEqual([3]);
  });

  it('starts the transaction with BEGIN IMMEDIATE (a second connection cannot begin a write while it is open)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'orch-tx-'));
    dirs.push(dir);
    const file = join(dir, 'a.db');
    const { tx } = setup(file);
    const other = new Database(file, { timeout: 0 });
    tx(() => {
      expect(() => other.exec('BEGIN IMMEDIATE')).toThrow(/locked|busy/i);
    });
    other.exec('BEGIN IMMEDIATE');
    other.exec('ROLLBACK');
    other.close();
  });
});
