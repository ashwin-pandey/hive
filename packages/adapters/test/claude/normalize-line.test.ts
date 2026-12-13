import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { finalizeSummary } from '../../src/claude/finalize-summary';
import { newSummary } from '../../src/claude/new-summary';
import { normalizeLine } from '../../src/claude/normalize-line';

const fx = (name: string): string => readFileSync(new URL(`../../fixtures/claude/${name}`, import.meta.url), 'utf8');
interface Expected { fixture: string; events: unknown[]; summary: { provider_session_id: string; model: string; tokens: unknown; worst_rate_status: string | null; rejected_resets_at: number | null; denials: unknown[]; final_text_length: number } }
function run(text: string) {
  const sum = newSummary();
  const events = text.split('\n').filter((l) => l.trim() !== '').flatMap((l) => normalizeLine(JSON.parse(l), sum));
  return { events, summary: finalizeSummary(sum) };
}

describe('normalizeLine on the recorded Claude Code fixtures', () => {
  for (const name of ['ok', 'permission-denied', 'max-turns', 'bad-model']) {
    it(`${name}: events and summary equal the expected file`, () => {
      const exp = JSON.parse(fx(`${name}.expected.json`)) as Expected;
      const { events, summary } = run(fx(exp.fixture));
      expect(events).toEqual(exp.events);
      expect(summary.provider_session_id).toBe(exp.summary.provider_session_id);
      expect(summary.model).toBe(exp.summary.model);
      expect(summary.tokens).toEqual(exp.summary.tokens);
      expect(summary.worst_rate_status).toBe(exp.summary.worst_rate_status);
      expect(summary.rejected_resets_at).toBe(exp.summary.rejected_resets_at);
      expect(summary.denials).toEqual(exp.summary.denials);
      expect(summary.final_text?.length).toBe(exp.summary.final_text_length);
    });
  }
});

describe('normalizeLine edge cases', () => {
  it('returns no events for non-objects, unknown types, other system subtypes and stream_event', () => {
    const s = newSummary();
    for (const o of [null, 5, 'x', [], {}, { type: 'weird' }, { type: 'system', subtype: 'hook_started' }, { type: 'system', subtype: 'thinking_tokens' }, { type: 'stream_event' }]) expect(normalizeLine(o, s)).toEqual([]);
  });
  it('skips thinking blocks and blank text, keeps block order', () => {
    const s = newSummary();
    const line = { type: 'assistant', message: { id: 'm1', content: [{ type: 'thinking', thinking: 'hmm' }, { type: 'text', text: '  \n' }, { type: 'text', text: 'Hello' }, { type: 'tool_use', id: 'tu1', name: 'Read', input: { file_path: 'a.ts' } }] } };
    expect(normalizeLine(line, s)).toEqual([{ type: 'text', text: 'Hello' }, { type: 'tool_use', tool_use_id: 'tu1', name: 'Read', input_preview: '{"file_path":"a.ts"}' }]);
  });
  it('cuts a long tool input preview to 500 characters plus the ellipsis', () => {
    const s = newSummary();
    const ev = normalizeLine({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't', name: 'Write', input: { c: 'q'.repeat(900) } }] } }, s)[0];
    expect(ev?.type === 'tool_use' && ev.input_preview.length).toBe(501);
  });
  it('joins text blocks of an array tool_result and reads is_error', () => {
    const s = newSummary();
    const line = { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'tu1', is_error: true, content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] }] } };
    expect(normalizeLine(line, s)).toEqual([{ type: 'tool_result', tool_use_id: 'tu1', is_error: true, content_preview: 'a\nb' }]);
  });
  it('without a result line the token fallback counts the last usage of each message id once', () => {
    const s = newSummary();
    const msg = (id: string, out: number) => ({ type: 'assistant', message: { id, content: [], usage: { input_tokens: 1, cache_creation_input_tokens: 10, cache_read_input_tokens: 100, output_tokens: out } } });
    normalizeLine(msg('m1', 3), s);
    normalizeLine(msg('m1', 8), s);
    normalizeLine(msg('m2', 2), s);
    expect(finalizeSummary(s).tokens).toEqual({ tokens_in: 222, tokens_out: 10, input_tokens: 2, cache_creation_tokens: 20, cache_read_tokens: 200, cost_usd: null });
  });
  it('a result line cuts result_text at 2000 characters plus the ellipsis but keeps the full final_text', () => {
    const s = newSummary();
    const evs = normalizeLine({ type: 'result', subtype: 'success', is_error: false, result: 'r'.repeat(2500), usage: {}, modelUsage: {} }, s);
    const r = evs[1];
    expect(r?.type === 'result' && r.result_text.length).toBe(2001);
    expect(s.final_text?.length).toBe(2500);
  });
});
