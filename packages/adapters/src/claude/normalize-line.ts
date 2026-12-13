import type { Denial, SessionEvent } from '@orch/core/ports';
import type { SummaryAccumulator } from './new-summary';
import { FINAL_TEXT_MAX, PREVIEW_MAX, RESULT_TEXT_MAX } from '../constants';
import { contentPreview } from './content-preview';
import { ingestEvent } from './ingest-event';
import { normalizeRateLimit } from './normalize-rate-limit';
import { truncate } from './truncate';

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return v !== null && typeof v === 'object';
}

function asArray(v: unknown): unknown[] | null {
  return Array.isArray(v) ? v : null;
}

/** String(v ?? ''). */
function str(v: unknown): string {
  return String(v ?? '');
}

/** v when it is a finite number, else null. */
function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function normalizeLineUnsafe(o: Obj, sum: SummaryAccumulator): SessionEvent[] {
  const out: SessionEvent[] = [];
  let finalText: string | null = null;

  if (o.type === 'system' && o.subtype === 'init') {
    out.push({
      type: 'init',
      provider_session_id: str(o.session_id),
      model: str(o.model),
      cwd: str(o.cwd),
      permission_mode: str(o.permissionMode),
      claude_code_version: str(o.claude_code_version),
    });
  } else if (o.type === 'system' && o.subtype === 'permission_denied') {
    out.push({
      type: 'permission_denied',
      tool_name: str(o.tool_name),
      tool_use_id: str(o.tool_use_id),
      reason_type: str(o.decision_reason_type),
      message: truncate(str(o.message), PREVIEW_MAX),
    });
  } else if (o.type === 'assistant' && isObj(o.message) && asArray(o.message.content) !== null) {
    const msg = o.message;
    if (msg.id && isObj(msg.usage)) {
      const u = msg.usage;
      sum.msgUsage.set(String(msg.id), {
        input: num(u.input_tokens) ?? 0,
        cc: num(u.cache_creation_input_tokens) ?? 0,
        cr: num(u.cache_read_input_tokens) ?? 0,
        out: num(u.output_tokens) ?? 0,
      });
    }
    for (const b of asArray(msg.content) ?? []) {
      if (!isObj(b)) continue;
      const t = b.text;
      if (b.type === 'text' && typeof t === 'string' && t.trim() !== '') {
        out.push({ type: 'text', text: t });
      } else if (b.type === 'tool_use') {
        out.push({
          type: 'tool_use',
          tool_use_id: str(b.id),
          name: str(b.name),
          input_preview: truncate(JSON.stringify(b.input ?? {}), PREVIEW_MAX),
        });
      }
    }
  } else if (o.type === 'user' && isObj(o.message) && asArray(o.message.content) !== null) {
    for (const b of asArray(o.message.content) ?? []) {
      if (!isObj(b) || b.type !== 'tool_result') continue;
      out.push({
        type: 'tool_result',
        tool_use_id: str(b.tool_use_id),
        is_error: b.is_error === true,
        content_preview: contentPreview(b.content),
      });
    }
  } else if (o.type === 'rate_limit_event' && isObj(o.rate_limit_info)) {
    out.push(normalizeRateLimit(o.rate_limit_info));
  } else if (o.type === 'result') {
    const u: Obj = isObj(o.usage) ? o.usage : {};
    const modelKeys = isObj(o.modelUsage) ? Object.keys(o.modelUsage) : [];
    const model: string | null = modelKeys.length > 0 ? String(modelKeys[0]) : sum.model || null;
    out.push({
      type: 'usage',
      model,
      input_tokens: num(u.input_tokens) ?? 0,
      cache_creation_tokens: num(u.cache_creation_input_tokens) ?? 0,
      cache_read_tokens: num(u.cache_read_input_tokens) ?? 0,
      output_tokens: num(u.output_tokens) ?? 0,
      cost_usd: num(o.total_cost_usd),
    });

    const text = typeof o.result === 'string' ? o.result : '';
    const permission_denials: Denial[] = [];
    for (const d of asArray(o.permission_denials) ?? []) {
      if (isObj(d)) permission_denials.push({ tool_name: str(d.tool_name), tool_use_id: str(d.tool_use_id) });
    }
    const errorsArr = asArray(o.errors);
    out.push({
      type: 'result',
      subtype: str(o.subtype),
      is_error: o.is_error === true,
      result_text: truncate(text, RESULT_TEXT_MAX),
      num_turns: num(o.num_turns) ?? 0,
      stop_reason: typeof o.stop_reason === 'string' ? o.stop_reason : null,
      terminal_reason: typeof o.terminal_reason === 'string' ? o.terminal_reason : null,
      duration_ms: num(o.duration_ms) ?? 0,
      permission_denials,
      api_error_status: num(o.api_error_status),
      errors: errorsArr ? errorsArr.map((e) => String(e)) : [],
    });
    finalText = text.slice(0, FINAL_TEXT_MAX);
  }

  for (const e of out) ingestEvent(sum, e);
  if (finalText !== null) sum.final_text = finalText;
  return out;
}

/**
 * One parsed stdout JSON object of `claude -p --output-format stream-json --verbose` ->
 * zero or more SessionEvents. Folds each event into `sum`. Never throws.
 */
export function normalizeLine(o: unknown, sum: SummaryAccumulator): SessionEvent[] {
  if (!isObj(o)) return [];
  try {
    return normalizeLineUnsafe(o, sum);
  } catch {
    return [];
  }
}
