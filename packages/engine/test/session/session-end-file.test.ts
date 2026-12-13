import { describe, it, expect } from 'vitest';
import { createTestEnv } from '../../src/testing/test-env';
import { writeSessionEnd, readSessionEnd, DEFAULT_SESSION_END } from '../../src/session-end-file';
import { readJsonFile } from '../../src/read-json-file';

const PATH = '/home/orch/logs/r-000001/s_00000001.end.json';
const end = { stderr_tail: 'boom', result_text: 'Provider error', denials: [{ tool_name: 'Bash', tool_use_id: 't1' }], limit: { resets_at: 1800003600000, account_id: 'a_000001' as const }, subtype: 'error_max_turns', max_turns: 60, file_state: 'invalid' as const, file_errors: ['$.status: not in enum'], planner_json: { gaps: [], ok: true } };

describe('readJsonFile', () => {
  it('parses a JSON file, and returns null when missing or invalid', async () => {
    const env = createTestEnv();
    env.fs.files.set('/a.json', '{"x":1}');
    env.fs.files.set('/b.json', 'nope');
    expect(await readJsonFile(env.fs, '/a.json')).toEqual({ x: 1 });
    expect(await readJsonFile(env.fs, '/b.json')).toBeNull();
    expect(await readJsonFile(env.fs, '/none.json')).toBeNull();
  });
});
describe('session end file', () => {
  it('writes next to the session log and reads the same value back', async () => {
    const env = createTestEnv();
    await writeSessionEnd(env.ctx, 'r-000001', 's_00000001', end);
    expect(env.fs.files.has(PATH)).toBe(true);
    expect(await readSessionEnd(env.ctx, 'r-000001', 's_00000001')).toEqual(end);
  });
  it('a missing or corrupt file gives the defaults', async () => {
    const env = createTestEnv();
    expect(await readSessionEnd(env.ctx, 'r-000001', 's_00000001')).toEqual(DEFAULT_SESSION_END);
    env.fs.files.set(PATH, '{{');
    expect(await readSessionEnd(env.ctx, 'r-000001', 's_00000001')).toEqual(DEFAULT_SESSION_END);
    expect(DEFAULT_SESSION_END).toEqual({ stderr_tail: '', result_text: null, denials: [], limit: null, subtype: null, max_turns: 0, file_state: 'missing', file_errors: [], planner_json: null });
  });
  it('missing fields of a partial file are filled from the defaults', async () => {
    const env = createTestEnv();
    env.fs.files.set(PATH, '{"stderr_tail":"x"}');
    expect(await readSessionEnd(env.ctx, 'r-000001', 's_00000001')).toEqual({ ...DEFAULT_SESSION_END, stderr_tail: 'x' });
  });
});
