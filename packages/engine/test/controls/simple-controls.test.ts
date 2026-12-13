import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { seedRun, seedTask, seedSession } from '../../src/testing/seed';
import { githubStatus } from '../../src/controls/github-status';
import { listMemoryNotes } from '../../src/controls/list-memory-notes';
import { readSessionLogTail } from '../../src/controls/read-session-log-tail';

describe('githubStatus and listMemoryNotes', () => {
  it('githubStatus returns the git ghAuthStatus result', async () => {
    const env = createTestEnv();
    expect(await githubStatus(env.ctx)).toEqual({ ok: true, message: 'ok' });
    env.git.results.ghAuthStatus = { ok: false, message: 'not logged in' };
    expect(await githubStatus(env.ctx)).toEqual({ ok: false, message: 'not logged in' });
  });
  it('listMemoryNotes returns the notes of the run from the memory port', async () => {
    const env = createTestEnv();
    await env.memory.appendNotes('r-000001', 's_00000001', ['one', 'two']);
    expect((await listMemoryNotes(env.ctx, 'r-000001')).map((n) => n.text)).toEqual(['one', 'two']);
    expect(await listMemoryNotes(env.ctx, 'r-000002')).toEqual([]);
  });
});
describe('readSessionLogTail', () => {
  const setup = (text: string | null) => {
    const env = createTestEnv();
    seedRun(env.db); seedTask(env.db, { n: 1, state: 'building' });
    seedSession(env.db, { log_path: '/home/orch/logs/r-000001/s_00000001.jsonl' });
    if (text !== null) env.fs.files.set('/home/orch/logs/r-000001/s_00000001.jsonl', text);
    return env;
  };
  it('returns the last n lines of the log file', async () => {
    const env = setup('a\nb\nc\nd\n');
    expect(await readSessionLogTail(env.ctx, 's_00000001', 2)).toBe('c\nd');
    expect(await readSessionLogTail(env.ctx, 's_00000001', 10)).toBe('a\nb\nc\nd');
  });
  it('returns an empty string for a missing file, an unknown session or a session without log_path', async () => {
    const env = setup(null);
    expect(await readSessionLogTail(env.ctx, 's_00000001', 5)).toBe('');
    expect(await readSessionLogTail(env.ctx, 's_00000099', 5)).toBe('');
    env.db.tables.sessions.get('s_00000001')!.log_path = null;
    expect(await readSessionLogTail(env.ctx, 's_00000001', 5)).toBe('');
  });
  it('cuts the result to the last 65536 bytes', async () => {
    const env = setup('x'.repeat(70000) + '\nend');
    const out = await readSessionLogTail(env.ctx, 's_00000001', 100);
    expect(out.length).toBe(65536);
    expect(out.endsWith('\nend')).toBe(true);
  });
});
