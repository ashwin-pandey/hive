import type { SessionEvent } from '@orch/core/ports';
import type { SummaryAccumulator } from '../claude/new-summary';
import { ingestEvent } from '../claude/ingest-event';
import { truncate } from '../claude/truncate';
import { FINAL_TEXT_MAX, PREVIEW_MAX, RESULT_TEXT_MAX } from '../constants';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v));
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/**
 * One parser per Antigravity session. Input lines look like
 * {"event":"init"|"step_update"|"result", ...}; see fixtures/antigravity/*.jsonl.
 * Streamed text arrives in pieces per step and is emitted once when the step is done.
 */
export function createAntigravityNormalizer(req: { model: string }): (parsed: unknown, acc: SummaryAccumulator) => SessionEvent[] {
  const textByStep = new Map<number, string>();
  let model = req.model;

  return (parsed, acc) => {
    const out: SessionEvent[] = [];
    try {
      if (isObj(parsed)) collect(parsed, out);
    } catch {
      // a malformed line yields no events
    }
    for (const e of out) ingestEvent(acc, e);
    return out;
  };

  function collect(o: Obj, out: SessionEvent[]): void {
    if (o.event === 'init' && isObj(o.init)) {
      const i = o.init;
      model = str(i.model) || model;
      out.push({
        type: 'init',
        provider_session_id: str(o.conversation_id),
        model,
        cwd: str(i.cwd),
        permission_mode: str(i.permission_mode),
        claude_code_version: '',
      });
      return;
    }
    if (o.event === 'step_update' && isObj(o.step_update)) {
      step(o.step_update, out);
      return;
    }
    if (o.event === 'result' && isObj(o.result)) result(o.result, out);
  }

  function step(s: Obj, out: SessionEvent[]): void {
    const idx = num(s.step_index);
    const state = str(s.state);
    const type = str(s.step_type);
    if (type === 'agent_response') {
      const piece = str(s.text_delta);
      const text = (textByStep.get(idx) ?? '') + piece;
      if (state === 'DONE') {
        textByStep.delete(idx);
        const final = text.trim();
        if (final !== '') out.push({ type: 'text', text: final.slice(0, FINAL_TEXT_MAX) });
      } else {
        textByStep.set(idx, text);
      }
      return;
    }
    if (type !== 'tool') return;
    const info = isObj(s.tool_info) ? s.tool_info : {};
    const name = str(s.tool_name) || str(info.name);
    const id = `${str(s.conversation_id)}:${idx}`;
    if (state === 'ACTIVE') {
      out.push({ type: 'tool_use', tool_use_id: id, name, input_preview: truncate(JSON.stringify(info.parameters ?? {}), PREVIEW_MAX) });
    } else if (state === 'DONE') {
      out.push({ type: 'tool_result', tool_use_id: id, is_error: false, content_preview: truncate(str(info.output), PREVIEW_MAX) });
    } else if (state === 'ERROR') {
      const message = isObj(info.error) ? str(info.error.message) : '';
      out.push({ type: 'tool_result', tool_use_id: id, is_error: true, content_preview: truncate(message, PREVIEW_MAX) });
      if (/denied|permission check failed/i.test(message)) {
        out.push({
          type: 'permission_denied',
          tool_name: name,
          tool_use_id: id,
          reason_type: /pre-tool hook/i.test(message) ? 'hook' : 'permission',
          message: truncate(message, PREVIEW_MAX),
        });
      }
    }
  }

  function result(r: Obj, out: SessionEvent[]): void {
    const u = isObj(r.usage) ? r.usage : {};
    out.push({
      type: 'usage',
      model,
      input_tokens: num(u.input_tokens),
      cache_creation_tokens: 0,
      cache_read_tokens: num(u.cache_read_tokens),
      output_tokens: num(u.output_tokens) + num(u.thinking_tokens),
      cost_usd: null,
    });
    const ok = str(r.status).toUpperCase() === 'SUCCESS';
    const error = str(r.error);
    const denied = Array.isArray(r.denied_actions) ? r.denied_actions : [];
    out.push({
      type: 'result',
      subtype: ok ? 'success' : 'error',
      is_error: !ok,
      result_text: truncate(str(r.response) || error, RESULT_TEXT_MAX),
      num_turns: num(r.num_turns),
      stop_reason: null,
      terminal_reason: null,
      duration_ms: Math.round(num(r.duration_seconds) * 1000),
      permission_denials: denied.map((d, i) => ({ tool_name: isObj(d) ? str(d.display_name) || str(d.action) : 'unknown', tool_use_id: `denied-${i}` })),
      api_error_status: null,
      errors: error === '' ? [] : [truncate(error, RESULT_TEXT_MAX)],
    });
  }
}
