import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ERROR_CATALOG, ERROR_CODES } from '../../src/errors/error-catalog';

interface Entry { code: string; http: number; title: string; retryable: boolean }
const entries: Entry[] = JSON.parse(readFileSync(resolve(process.cwd(), '../../packages/contract/errors.json'), 'utf8'));

describe('ERROR_CATALOG', () => {
  it('lists every code of errors.json in the same order', () => {
    expect([...ERROR_CODES]).toEqual(entries.map((e) => e.code));
  });
  it('has exactly 19 codes', () => {
    expect(ERROR_CODES.length).toBe(19);
    expect(Object.keys(ERROR_CATALOG).length).toBe(19);
  });
  it('matches http, title and retryable of every entry', () => {
    for (const e of entries) {
      expect(ERROR_CATALOG[e.code as keyof typeof ERROR_CATALOG]).toEqual({ http: e.http, title: e.title, retryable: e.retryable });
    }
  });
  it('spot checks', () => {
    expect(ERROR_CATALOG.precondition_failed.http).toBe(412);
    expect(ERROR_CATALOG.gh_not_authenticated).toEqual({ http: 503, title: 'GitHub CLI not authenticated', retryable: true });
    expect(ERROR_CATALOG.replay_too_large.http).toBe(410);
  });
});
