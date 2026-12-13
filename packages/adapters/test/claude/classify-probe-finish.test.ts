import { describe, expect, it } from 'vitest';
import type { RateLimitEvent, ResultEvent, RunFinish } from '@orch/core/ports';
import { classifyProbeFinish } from '../../src/claude/classify-probe-finish';
import { spawnFailedFinish } from '../../src/spawn-failed-finish';

const result = (p: Partial<ResultEvent>): ResultEvent => ({ type: 'result', subtype: 'success', is_error: false, result_text: 'OK', num_turns: 1, stop_reason: 'end_turn', terminal_reason: 'completed', duration_ms: 1, permission_denials: [], api_error_status: null, errors: [], ...p });
const rate: RateLimitEvent = { type: 'rate_limit', status: 'allowed', rate_limit_type: null, resets_at: null, five_hour: null, seven_day: null };
function finish(p: { result?: ResultEvent | null; stderr?: string; cancel?: 'timeout' | null; model?: string | null; rate?: RateLimitEvent | null }): RunFinish {
  const base = spawnFailedFinish(5, p.stderr ?? '');
  return { ...base, spawn_failed: false, exit_code: 0, cancel_reason: p.cancel ?? null, summary: { ...base.summary, result: p.result === undefined ? result({}) : p.result, model: p.model === undefined ? 'claude-haiku-5-5' : p.model, latest_rate: p.rate ?? null } };
}
const run = (f: RunFinish) => classifyProbeFinish({ finish: f, version: '2.1.346', spawnError: null });

describe('classifyProbeFinish', () => {
  it('ok: a non-error result with non-blank text returns version, init model and the latest rate event', () => {
    expect(run(finish({ rate }))).toEqual({ ok: true, version: '2.1.346', model: 'claude-haiku-5-5', rate });
    expect(run(finish({}))).toMatchObject({ ok: true, rate: null });
  });
  it('timeout wins over everything else', () => {
    expect(run(finish({ cancel: 'timeout', result: null }))).toMatchObject({ ok: false, code: 'timeout' });
  });
  it('not_logged_in: api_error_status 401', () => {
    expect(run(finish({ result: result({ is_error: true, api_error_status: 401, result_text: 'Failed' }) }))).toEqual({ ok: false, code: 'not_logged_in', message: 'Failed' });
  });
  it('not_logged_in: the result or stderr text matches the login pattern', () => {
    for (const text of ['Not logged in. Please run /login', 'Invalid API key', 'OAuth token revoked: please authenticate', 'Unauthorised request', 'bad credentials']) {
      expect(run(finish({ result: result({ is_error: true, result_text: text }) }))).toMatchObject({ ok: false, code: 'not_logged_in' });
    }
    expect(run(finish({ result: null, stderr: 'Error: please log in first\n' }))).toMatchObject({ ok: false, code: 'not_logged_in' });
  });
  it('error with the first 200 characters of the result text (bad model)', () => {
    const r = run(finish({ result: result({ is_error: true, api_error_status: 404, result_text: "There's an issue with the selected model " + 'm'.repeat(300) }) }));
    expect(r).toMatchObject({ ok: false, code: 'error' });
    expect(r.ok === false && r.message.length).toBe(200);
    expect(r.ok === false && r.message.startsWith("There's an issue")).toBe(true);
  });
  it('error with the stderr tail when there is no result, and with a generic message when nothing is known', () => {
    expect(run(finish({ result: null, stderr: 'segfault\n' }))).toEqual({ ok: false, code: 'error', message: 'segfault' });
    expect(run(finish({ result: null }))).toEqual({ ok: false, code: 'error', message: 'probe failed' });
  });
  it('a non-error result with blank text is an error', () => {
    expect(run(finish({ result: result({ result_text: '   ' }) }))).toMatchObject({ ok: false, code: 'error' });
  });
  it('spawn failure: ENOENT and EACCES are not_installed, anything else is error', () => {
    const f = spawnFailedFinish(0, '');
    expect(classifyProbeFinish({ finish: f, version: '1.0.0', spawnError: { code: 'ENOENT', message: 'spawn claude ENOENT' } })).toEqual({ ok: false, code: 'not_installed', message: 'spawn claude ENOENT' });
    expect(classifyProbeFinish({ finish: f, version: '1.0.0', spawnError: { code: 'EACCES', message: 'denied' } })).toMatchObject({ code: 'not_installed' });
    expect(classifyProbeFinish({ finish: f, version: '1.0.0', spawnError: { code: null, message: 'weird' } })).toEqual({ ok: false, code: 'error', message: 'weird' });
  });
});
