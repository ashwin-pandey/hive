import { describe, expect, it } from 'vitest';
import { createPr } from '../../src/exec/create-pr';
import { ghPrListArgv } from '../../src/argv/gh-pr-list-argv';
import { ghPrCreateArgv } from '../../src/argv/gh-pr-create-argv';
import { makeHarness, R, RUN } from '../helpers/harness';
import type { Route } from '../helpers/route-exec';

const U = 'https://github.com/o/n/pull/7';
const empty: Route = { when: 'gh pr list', reply: { stdout: '[]' } };
const created: Route = { when: 'gh pr create', reply: { stdout: U + '\n' } };
const create = (title: string, body: string, draft: boolean) => ghPrCreateArgv({ repo: 'o/n', base: 'main', head: R, title, body, draft });

describe('createPr', () => {
  it('lists first, then creates a draft PR and returns the url; fires pr.afterCreate', async () => {
    const h = makeHarness({ routes: [empty, created] });
    expect(await createPr(h.ctx, RUN, 'T', 'B')).toEqual({ url: U });
    expect(h.argvs()).toEqual([ghPrListArgv('o/n', R), create('T', 'B', true)]);
    expect(h.faults).toEqual(['pr.afterCreate']);
  });
  it('returns an existing OPEN PR without creating', async () => {
    const h = makeHarness({ routes: [{ when: 'gh pr list', reply: { stdout: JSON.stringify([{ url: 'https://github.com/o/n/pull/3', state: 'OPEN' }]) } }] });
    expect(await createPr(h.ctx, RUN, 'T', 'B')).toEqual({ url: 'https://github.com/o/n/pull/3' });
    expect(h.argvs()).toEqual([ghPrListArgv('o/n', R)]);
    expect(h.faults).toEqual([]);
  });
  it('retries without --draft when drafts are not supported', async () => {
    const h = makeHarness({ routes: [empty,
      { when: 'gh pr create', times: 1, reply: { exitCode: 1, stderr: 'Draft pull requests are not supported in this repository' } }, created] });
    expect(await createPr(h.ctx, RUN, 'T', 'B')).toEqual({ url: U });
    expect(h.argvs()).toEqual([ghPrListArgv('o/n', R), create('T', 'B', true), create('T', 'B', false)]);
  });
  it('on "already exists" it falls back to findPr', async () => {
    const h = makeHarness({ routes: [
      { when: 'gh pr list', times: 1, reply: { stdout: '[]' } },
      { when: 'gh pr create', reply: { exitCode: 1, stderr: 'a pull request for branch "orch/r-4kx9m2/run" already exists' } },
      { when: 'gh pr list', reply: { stdout: JSON.stringify([{ url: U, state: 'OPEN' }]) } },
    ] });
    expect(await createPr(h.ctx, RUN, 'T', 'B')).toEqual({ url: U });
    expect(h.argvs()).toEqual([ghPrListArgv('o/n', R), create('T', 'B', true), ghPrListArgv('o/n', R)]);
  });
  it('takes the last output line that looks like a PR url', async () => {
    const h = makeHarness({ routes: [empty, { when: 'gh pr create', reply: { stdout: 'Creating pull request for x into main\n\n' + U + '\n' } }] });
    expect(await createPr(h.ctx, RUN, 'T', 'B')).toEqual({ url: U });
  });
  it('output without a PR url throws unknown', async () => {
    const h = makeHarness({ routes: [empty, { when: 'gh pr create', reply: { stdout: 'weird\n' } }] });
    expect((await createPr(h.ctx, RUN, 'T', 'B').catch((x) => x)).kind).toBe('unknown');
  });
  it('cuts a title over 256 chars and a body over 60000 chars (ending with "...(truncated)")', async () => {
    const h = makeHarness({ routes: [empty, created] });
    await createPr(h.ctx, RUN, 't'.repeat(300), 'b'.repeat(70000));
    const body = 'b'.repeat(59985) + '\n...(truncated)';
    expect(body.length).toBe(60000);
    expect(h.argvs()[1]).toEqual(create('t'.repeat(256), body, true));
  });
  it('a body of exactly 60000 chars is not cut', async () => {
    const h = makeHarness({ routes: [empty, created] });
    await createPr(h.ctx, RUN, 'T', 'b'.repeat(60000));
    expect(h.argvs()[1]).toEqual(create('T', 'b'.repeat(60000), true));
  });
  it('a crash after create rejects; a rerun returns the existing PR via findPr', async () => {
    const h = makeHarness({ crashAt: 'pr.afterCreate', routes: [
      { when: 'gh pr list', times: 1, reply: { stdout: '[]' } }, created,
      { when: 'gh pr list', reply: { stdout: JSON.stringify([{ url: U, state: 'OPEN' }]) } }] });
    await expect(createPr(h.ctx, RUN, 'T', 'B')).rejects.toThrow('CRASH:pr.afterCreate');
    expect(await createPr(h.ctx, RUN, 'T', 'B')).toEqual({ url: U });
  });
  it('another gh failure is thrown classified', async () => {
    const h = makeHarness({ routes: [empty, { when: 'gh pr create', reply: { exitCode: 1, stderr: 'GraphQL: Resource not accessible (HTTP/2 403)' } }] });
    expect((await createPr(h.ctx, RUN, 'T', 'B').catch((x) => x)).kind).toBe('auth');
  });
});
