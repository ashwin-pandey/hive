import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SessionEvent } from '@orch/core/ports';
import { newSummary } from '../../src/claude/new-summary';
import { createAntigravityNormalizer } from '../../src/antigravity/normalize';

const load = (name: string): unknown[] => readFileSync(new URL(`../../fixtures/antigravity/${name}`, import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

function replay(name: string, model = 'gemini-4-carbon-low') {
  const norm = createAntigravityNormalizer({ model });
  const acc = newSummary();
  const events: SessionEvent[] = [];
  for (const line of load(name)) events.push(...norm(line, acc));
  return { events, acc };
}
const of = <T extends SessionEvent['type']>(events: SessionEvent[], t: T) => events.filter((e): e is Extract<SessionEvent, { type: T }> => e.type === t);

describe('antigravity normalizer: a real session with tools', () => {
  const { events, acc } = replay('session-tools.jsonl');
  it('starts with init carrying the conversation id, model and cwd', () => {
    const init = of(events, 'init')[0]!;
    expect(init.provider_session_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(init.model).toBe('gemini-4-carbon-low');
    expect(init.cwd).toContain('agyws');
  });
  it('turns each tool step into tool_use then tool_result with the same id', () => {
    const uses = of(events, 'tool_use');
    const results = of(events, 'tool_result');
    expect(uses.map((u) => u.name)).toEqual(['write_file', 'read_file', 'run_command', 'run_command']);
    expect(results.map((r) => r.tool_use_id)).toEqual(uses.map((u) => u.tool_use_id));
    expect(results.every((r) => !r.is_error)).toBe(true);
    expect(uses[2]!.input_preview).toContain('ls -la');
    expect(results[3]!.content_preview).toContain('done');
  });
  it('joins streamed text pieces into one text event per step', () => {
    const texts = of(events, 'text');
    expect(texts).toHaveLength(1);
    expect(texts[0]!.text).toContain('FINISHED');
    expect(texts[0]!.text).toContain('notes.txt');
  });
  it('ends with usage and a successful result, and folds both into the summary', () => {
    const usage = of(events, 'usage')[0]!;
    expect(usage.input_tokens).toBeGreaterThan(0);
    expect(usage.output_tokens).toBeGreaterThan(0);
    expect(usage.cost_usd).toBeNull();
    const result = of(events, 'result')[0]!;
    expect(result).toMatchObject({ subtype: 'success', is_error: false, permission_denials: [] });
    expect(result.result_text).toContain('FINISHED');
    expect(acc.result).toEqual(result);
    expect(acc.provider_session_id).toBe(of(events, 'init')[0]!.provider_session_id);
    expect(acc.final_text).toContain('FINISHED');
  });
});

describe('antigravity normalizer: a refused command', () => {
  const { events, acc } = replay('session-denied.jsonl');
  it('marks the tool result as an error and reports a permission denial', () => {
    expect(of(events, 'tool_result')[0]!.is_error).toBe(true);
    const denied = of(events, 'permission_denied');
    expect(denied).toHaveLength(1);
    expect(denied[0]).toMatchObject({ tool_name: 'run_command', reason_type: 'permission' });
  });
  it('lists the denied actions from the result line', () => {
    const result = of(events, 'result')[0]!;
    expect(result.permission_denials).toEqual([{ tool_name: 'Bash', tool_use_id: 'denied-0' }]);
    expect(acc.denials.map((d) => d.tool_name)).toContain('run_command');
  });
});

describe('antigravity normalizer: edge cases', () => {
  const run = (lines: unknown[]) => {
    const norm = createAntigravityNormalizer({ model: 'm' });
    const acc = newSummary();
    return lines.flatMap((l) => norm(l, acc));
  };
  it('reports a hook denial with reason_type hook', () => {
    const events = run([{ event: 'step_update', step_update: { conversation_id: 'c', step_index: 2, state: 'ERROR', step_type: 'tool', tool_name: 'run_command', tool_info: { name: 'run_command', parameters: {}, error: { message: 'tool call denied by pre-tool hook: blocked by Hive policy' } } } }]);
    expect(of(events, 'permission_denied')[0]).toMatchObject({ reason_type: 'hook' });
  });
  it('maps an error result to is_error with the error text', () => {
    const events = run([{ event: 'result', result: { status: 'ERROR', response: '', error: 'authentication failed or timed out', duration_seconds: 0, num_turns: 0, usage: {} } }]);
    expect(of(events, 'result')[0]).toMatchObject({ subtype: 'error', is_error: true, result_text: 'authentication failed or timed out', errors: ['authentication failed or timed out'] });
  });
  it('ignores unknown lines and non-objects without throwing', () => {
    expect(run([null, 5, 'x', { event: 'something_new' }, { event: 'step_update' }])).toEqual([]);
  });
});
