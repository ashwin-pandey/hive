import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CancelReason } from '@orch/core/ports';
import { classifyOutcome } from '../src/classify-outcome';
import { finalizeSummary } from '../src/claude/finalize-summary';
import { ingestEvent } from '../src/claude/ingest-event';
import { newSummary } from '../src/claude/new-summary';

const dir = '../fixtures/fake-scenarios/';
const read = (f: string): string => readFileSync(new URL(dir + f, import.meta.url), 'utf8');
interface Step { op: string; event?: Parameters<typeof ingestEvent>[1]; path?: string; content?: unknown; ms?: number; code?: number | null; signal?: string | null }
const exp = JSON.parse(read('expected.json')) as { now: number; request: { role: 'builder'; limits: { timeoutMs: number } }; scenarios: Record<string, { file_state: 'valid' | 'missing' | 'invalid'; expect: Record<string, unknown> }> };

// Replays the steps like the fake adapter does, without any process: emit events, note the exit step, stop on a sleep past the timeout.
function replay(name: string) {
  const sum = newSummary();
  let exit_code: number | null = 0;
  let signal: string | null = null;
  let cancel_reason: CancelReason | null = null;
  let status: 'done' | 'blocked' | 'needs_input' | null = null;
  let elapsed = 0;
  for (const line of read(name + '.jsonl').split('\n')) {
    if (line.trim() === '') continue;
    const s = JSON.parse(line) as Step;
    if (s.op === 'emit' && s.event) { ingestEvent(sum, s.event); if (s.event.type === 'result') sum.final_text = s.event.result_text; }
    else if (s.op === 'write_file' && s.path === '.orch/out/result.json') { const st = (s.content as { status?: string }).status; status = st === 'done' || st === 'blocked' || st === 'needs_input' ? st : null; }
    else if (s.op === 'sleep') { elapsed += s.ms ?? 0; if (elapsed >= exp.request.limits.timeoutMs) { cancel_reason = 'timeout'; exit_code = null; signal = 'SIGTERM'; break; } }
    else if (s.op === 'exit') { exit_code = s.code ?? null; signal = s.signal ?? null; break; }
  }
  if (exit_code === null && signal === null) signal = 'SIGSEGV';
  return { summary: finalizeSummary(sum), exit_code, signal, cancel_reason, status };
}

describe('classifyOutcome on the eight fake scenarios', () => {
  it('has the eight scenario names', () => {
    expect(Object.keys(exp.scenarios).sort()).toEqual(['crash', 'invalid_result', 'limit_hit_reset', 'needs_input', 'permission_denied', 'quality_failure', 'success', 'timeout']);
  });
  for (const [name, want] of Object.entries(exp.scenarios)) {
    it(`${name}`, () => {
      const r = replay(name);
      const file = { state: want.file_state, result_status: want.file_state === 'valid' ? r.status : null, verdict: null };
      const c = classifyOutcome({ role: 'builder', now: exp.now, spawn_failed: false, cancel_reason: r.cancel_reason, exit_code: r.exit_code, signal: r.signal, summary: r.summary, limit_message: null, file });
      expect({ outcome: c.outcome, exit_reason: c.exit_reason, result_status: c.result_status, verdict: c.verdict, limit_resets_at: c.limit ? c.limit.resets_at : null }).toEqual(want.expect);
    });
  }
});
