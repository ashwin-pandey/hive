import { describe, expect, it } from 'vitest';
import type { AgentRun, ClaudeAdapterConfig, ProbeResult, RunFinish, RunRequest, SessionEvent } from '@orch/core/ports';
import { probeClaude } from '../../src/claude/probe-claude';
import { spawnFailedFinish } from '../../src/spawn-failed-finish';

const cfg: ClaudeAdapterConfig = { claudeBin: '/bin/claude', path: '/bin', home: '/h', scratchDir: '/scratch', killGraceMs: 10 };
const okFinish = (): RunFinish => {
  const b = spawnFailedFinish(1, '');
  const result = { type: 'result' as const, subtype: 'success', is_error: false, result_text: 'OK', num_turns: 1, stop_reason: null, terminal_reason: null, duration_ms: 1, permission_denials: [], api_error_status: null, errors: [] };
  return { ...b, spawn_failed: false, exit_code: 0, summary: { ...b.summary, result, model: 'claude-haiku-5-5' } };
};
function fakeSession(finish: RunFinish, events: SessionEvent[] = []) {
  const seen: RunRequest[] = [];
  const runSession = (req: RunRequest, onEvent: (e: SessionEvent) => void): AgentRun => { seen.push(req); for (const e of events) onEvent(e); return { pid: 1, finished: Promise.resolve(finish), getDeadlineMono: () => 0, setDeadlineMono: () => undefined }; };
  return { runSession, seen };
}
const versionOk = async () => ({ ok: true as const, version: '2.1.346' });

describe('probeClaude', () => {
  it('runs one planner session with the probe request and returns ok', async () => {
    const s = fakeSession(okFinish());
    const r: ProbeResult = await probeClaude(cfg, s.runSession, { accountConfigDir: '/acct' }, versionOk);
    expect(r).toEqual({ ok: true, version: '2.1.346', model: 'claude-haiku-5-5', rate: null });
    expect(s.seen).toEqual([{
      sessionId: 's_00000000', runId: 'r-000000', taskId: null, role: 'planner', model: 'haiku', workdir: '/scratch', prompt: 'Reply with the single word OK.', system: '',
      limits: { maxTurns: 1, timeoutMs: 60000 }, policy: { allowedTools: [], disallowedTools: [], settingsPath: '' }, gitIdentity: null, accountConfigDir: '/acct', env: {}, rawLogPath: '',
    }]);
  });
  it('passes a requested model through', async () => {
    const s = fakeSession(okFinish());
    await probeClaude(cfg, s.runSession, { accountConfigDir: '/acct', model: 'sonnet' }, versionOk);
    expect(s.seen[0]?.model).toBe('sonnet');
  });
  it('returns the version failure without starting a session', async () => {
    const s = fakeSession(okFinish());
    const r = await probeClaude(cfg, s.runSession, { accountConfigDir: '/acct' }, async () => ({ ok: false as const, code: 'not_installed' as const, message: 'no claude' }));
    expect(r).toEqual({ ok: false, code: 'not_installed', message: 'no claude' });
    expect(s.seen.length).toBe(0);
  });
  it('maps a spawn_error event of the session to not_installed', async () => {
    const s = fakeSession(spawnFailedFinish(0, ''), [{ type: 'spawn_error', code: 'ENOENT', message: 'spawn ENOENT' }]);
    expect(await probeClaude(cfg, s.runSession, { accountConfigDir: '/acct' }, versionOk)).toMatchObject({ ok: false, code: 'not_installed' });
  });
  it('never throws: an exception inside the session becomes error', async () => {
    const r = await probeClaude(cfg, () => { throw new Error('kaboom'); }, { accountConfigDir: '/acct' }, versionOk);
    expect(r).toEqual({ ok: false, code: 'error', message: 'kaboom' });
  });
});
