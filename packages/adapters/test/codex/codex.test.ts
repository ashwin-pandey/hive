import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RunRequest, SessionEvent } from '@orch/core/ports';
import { parseLimitMessage } from '../../../usage/src/parse-limit-message';
import { computeLimitUntil } from '../../../usage/src/compute-limit-until';
import { newSummary } from '../../src/claude/new-summary';
import { buildArgv, composePrompt } from '../../src/codex/build-argv';
import { buildEnv } from '../../src/codex/build-env';
import { createCodexNormalizer, rewriteLimitMessage } from '../../src/codex/normalize';
import { denyPrefixes, renderRules } from '../../src/codex/rules';

const load = (n: string): unknown[] => readFileSync(new URL(`../../fixtures/codex/${n}`, import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const NOW = Date.parse('2026-12-14T12:00:00Z');
function replay(name: string) {
  const norm = createCodexNormalizer({ model: 'gpt-5-codex', workdir: '/work' }, () => NOW);
  const acc = newSummary();
  const events: SessionEvent[] = [];
  for (const l of load(name)) events.push(...norm(l, acc));
  return { events, acc };
}
const of = <T extends SessionEvent['type']>(events: SessionEvent[], t: T) => events.filter((e): e is Extract<SessionEvent, { type: T }> => e.type === t);
const mkReq = (over: Partial<RunRequest> = {}): RunRequest => ({
  sessionId: 's_00000001', runId: 'r-000001', taskId: null, role: 'builder', model: 'gpt-5-codex', workdir: '/work', prompt: 'Do it.', system: 'Be careful.',
  limits: { maxTurns: 5, timeoutMs: 60000 }, policy: { allowedTools: [], disallowedTools: [], settingsPath: '' }, gitIdentity: null, accountConfigDir: '/acct', env: {}, rawLogPath: '', ...over,
}) as RunRequest;

describe('codex normalizer: a successful session', () => {
  const { events, acc } = replay('session-ok.jsonl');
  it('starts with init from the thread id', () => {
    expect(of(events, 'init')[0]).toMatchObject({ provider_session_id: '0199a213-81c0-7800-8aa1-bbab2a035a53', model: 'gpt-5-codex', cwd: '/work', permission_mode: 'workspace-write' });
  });
  it('maps commands and file changes to tool_use then tool_result, once per item', () => {
    const uses = of(events, 'tool_use');
    expect(uses.map((u) => [u.tool_use_id, u.name])).toEqual([['item_1', 'shell'], ['item_2', 'apply_patch'], ['item_3', 'shell']]);
    expect(uses[1]!.input_preview).toBe('add /work/notes.txt');
    const results = of(events, 'tool_result');
    expect(results.map((r) => [r.tool_use_id, r.is_error])).toEqual([['item_1', false], ['item_2', false], ['item_3', true]]);
    expect(results[0]!.content_preview).toContain('README.md');
  });
  it('emits the agent message as text and skips reasoning', () => {
    expect(of(events, 'text').map((t) => t.text)).toEqual(['Created notes.txt. The test run failed. FINISHED']);
  });
  it('separates cached tokens from input and builds the result from turn.completed', () => {
    expect(of(events, 'usage')[0]).toMatchObject({ input_tokens: 315, cache_read_tokens: 24448, output_tokens: 122, cost_usd: null });
    const result = of(events, 'result')[0]!;
    expect(result).toMatchObject({ subtype: 'success', is_error: false, result_text: 'Created notes.txt. The test run failed. FINISHED' });
    expect(acc.result).toEqual(result);
    expect(acc.final_text).toContain('FINISHED');
    expect(acc.provider_session_id).toBe('0199a213-81c0-7800-8aa1-bbab2a035a53');
  });
});

describe('codex normalizer: failures', () => {
  it('a usage-limit failure becomes an error result whose text the engine limit parser can read', () => {
    const { events } = replay('session-limit.jsonl');
    const result = of(events, 'result')[0]!;
    expect(result.is_error).toBe(true);
    expect(result.result_text).toContain('usage limit');
    expect(of(events, 'result')).toHaveLength(1);
    const parsed = parseLimitMessage(result.result_text);
    expect(parsed).not.toBeNull();
    expect(computeLimitUntil(parsed!, NOW)).toBe(NOW + (3 * 60 + 12) * 60 * 1000);
  });
  it('a declined command reports a permission denial', () => {
    const norm = createCodexNormalizer({ model: 'm', workdir: '/w' }, () => NOW);
    const events = norm({ type: 'item.completed', item: { id: 'i', type: 'command_execution', command: 'git push', aggregated_output: '', exit_code: null, status: 'declined' } }, newSummary());
    expect(of(events, 'permission_denied')[0]).toMatchObject({ tool_name: 'shell', reason_type: 'sandbox' });
    expect(of(events, 'tool_result')[0]!.is_error).toBe(true);
  });
  it('turn.failed without a message falls back to the last error event', () => {
    const norm = createCodexNormalizer({ model: 'm', workdir: '/w' }, () => NOW);
    const acc = newSummary();
    norm({ type: 'error', message: 'stream disconnected' }, acc);
    expect(of(norm({ type: 'turn.failed', error: {} }, acc), 'result')[0]).toMatchObject({ is_error: true, result_text: 'stream disconnected' });
  });
  it('ignores unknown and malformed lines', () => {
    const norm = createCodexNormalizer({ model: 'm', workdir: '/w' }, () => NOW);
    expect([null, 3, 'x', { type: 'new.event' }, { type: 'item.completed' }].flatMap((l) => norm(l, newSummary()))).toEqual([]);
  });
});

describe('rewriteLimitMessage', () => {
  it('reads relative waits in days, hours and minutes', () => {
    const out = rewriteLimitMessage('You have hit your usage limit, try again in 1 day 2 hours 5 minutes.', NOW);
    expect(out).toContain(`| ${Math.ceil((NOW + (86400 + 2 * 3600 + 300) * 1000) / 1000)}`);
  });
  it('reads clock times and leaves other messages alone', () => {
    expect(rewriteLimitMessage('Usage limit reached, try again at 7:41 PM.', NOW)).toContain('resets 7:41 PM');
    expect(rewriteLimitMessage('network down', NOW)).toBe('network down');
  });
});

describe('codex buildArgv and buildEnv', () => {
  it('runs exec --json in a workspace-write sandbox with no approvals, no network and no web search', () => {
    const a = buildArgv(mkReq());
    expect(a[0]).toBe('exec');
    expect(a).toEqual(expect.arrayContaining(['--json', '--model', 'gpt-5-codex', '--sandbox', 'workspace-write', '--cd', '/work', '--skip-git-repo-check']));
    expect(a).toEqual(expect.arrayContaining(['approval_policy="never"', 'sandbox_workspace_write.network_access=false', 'web_search="disabled"']));
    expect(a[a.length - 1]).toBe('Be careful.\n\n---\n\nDo it.');
    expect(composePrompt({ system: '', prompt: '-x' })).toBe('\n-x');
  });
  it('sets CODEX_HOME to the account folder and inherits nothing', () => {
    const e = buildEnv(mkReq(), { path: '/usr/bin', home: '/home/u' });
    expect(e).toMatchObject({ CODEX_HOME: '/acct', HOME: '/home/u', PATH: '/usr/bin' });
    expect(() => buildEnv(mkReq({ env: { SECRET: '1' } }), { path: '/p', home: '/h' })).toThrow('bad_env');
  });
});

describe('codex rules', () => {
  it('turns plain Bash deny entries into command prefixes and skips what cannot be expressed', () => {
    expect(denyPrefixes(['Bash(git push*)', 'Bash(curl*)', 'Bash(nc *)', 'Bash(git -*)', 'Edit(.env)', 'Bash(git push*)', 'Bash(rm *)'])).toEqual([['git', 'push'], ['curl'], ['nc'], ['rm']]);
  });
  it('renders one forbidden prefix_rule per prefix', () => {
    const text = renderRules([['git', 'push'], ['curl']]);
    expect(text).toContain('prefix_rule(pattern = ["git", "push"], decision = "forbidden"');
    expect(text).toContain('prefix_rule(pattern = ["curl"], decision = "forbidden"');
  });
});
