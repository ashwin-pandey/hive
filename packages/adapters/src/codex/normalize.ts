import type { SessionEvent } from '@orch/core/ports';
import type { SummaryAccumulator } from '../claude/new-summary';
import { ingestEvent } from '../claude/ingest-event';
import { truncate } from '../claude/truncate';
import { FINAL_TEXT_MAX, PREVIEW_MAX, RESULT_TEXT_MAX } from '../constants';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : v === undefined || v === null ? '' : String(v));
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

const UNIT_MS: Record<string, number> = { day: 86400000, hour: 3600000, hr: 3600000, minute: 60000, min: 60000, second: 1000, sec: 1000 };

/**
 * Codex words a usage-limit error as "... try again in 3 days 4 hours 12 minutes" or "... try again at 7:41 PM".
 * The engine's limit parser reads "limit ... | <epoch seconds>" or "limit ... resets 7:41 PM", so the text is rewritten into one of those.
 */
export function rewriteLimitMessage(message: string, now: number): string {
  if (!/usage limit|rate limit|limit (?:has been )?reached|hit your .*limit/i.test(message)) return message;
  const rel = /try again in\s+((?:\d+\s*(?:days?|hours?|hrs?|minutes?|mins?|seconds?|secs?)[\s,and]*)+)/i.exec(message);
  if (rel !== null) {
    let ms = 0;
    for (const m of (rel[1] ?? '').matchAll(/(\d+)\s*(day|hour|hr|minute|min|second|sec)/gi)) ms += Number(m[1]) * (UNIT_MS[(m[2] ?? '').toLowerCase()] ?? 0);
    if (ms > 0) return `${message}\nCodex usage limit reached | ${Math.ceil((now + ms) / 1000)}`;
  }
  const at = /try again at\s+(\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?)/i.exec(message);
  if (at !== null) return `${message}\nCodex usage limit reached, resets ${at[1]}`;
  return message;
}

/**
 * One parser per Codex session. Input lines are `codex exec --json` events:
 * thread.started, turn.started, item.started|completed, turn.completed, turn.failed, error.
 * Codex prints no final result line, so the result event is made from turn.completed or turn.failed.
 */
export function createCodexNormalizer(
  req: { model: string; workdir: string },
  now: () => number = Date.now,
): (parsed: unknown, acc: SummaryAccumulator) => SessionEvent[] {
  const started = new Set<string>();
  let lastMessage = '';
  let lastError = '';
  let resultSent = false;
  let turns = 0;
  const startedAt = now();
  const tokens = { input: 0, cached: 0, output: 0 };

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
    switch (o.type) {
      case 'thread.started':
        out.push({ type: 'init', provider_session_id: str(o.thread_id), model: req.model, cwd: req.workdir, permission_mode: 'workspace-write', claude_code_version: '' });
        return;
      case 'item.started':
        if (isObj(o.item)) toolStart(o.item, out);
        return;
      case 'item.completed':
        if (isObj(o.item)) itemDone(o.item, out);
        return;
      case 'turn.completed': {
        turns += 1;
        const u = isObj(o.usage) ? o.usage : {};
        tokens.input += num(u.input_tokens);
        tokens.cached += num(u.cached_input_tokens);
        tokens.output += num(u.output_tokens);
        out.push({
          type: 'usage',
          model: req.model,
          // Codex counts cached tokens inside input_tokens; the summary wants them apart.
          input_tokens: Math.max(0, tokens.input - tokens.cached),
          cache_creation_tokens: 0,
          cache_read_tokens: tokens.cached,
          output_tokens: tokens.output,
          cost_usd: null,
        });
        finish(out, false, lastMessage);
        return;
      }
      case 'turn.failed': {
        const message = isObj(o.error) ? str(o.error.message) : str(o.message);
        finish(out, true, message || lastError || 'turn failed');
        return;
      }
      case 'error':
        // Often a transient notice ("Reconnecting... 2/5") followed by turn.failed; remember it for the result.
        lastError = str(o.message);
        return;
      default:
    }
  }

  function toolName(item: Obj): string {
    switch (item.type) {
      case 'command_execution': return 'shell';
      case 'file_change': return 'apply_patch';
      case 'mcp_tool_call': return [str(item.server), str(item.tool)].filter((s) => s !== '').join('.') || 'mcp_tool';
      case 'web_search': return 'web_search';
      default: return str(item.type);
    }
  }

  function preview(item: Obj): string {
    if (item.type === 'command_execution') return truncate(str(item.command), PREVIEW_MAX);
    if (item.type === 'file_change' && Array.isArray(item.changes)) {
      return truncate(item.changes.map((c) => (isObj(c) ? `${str(c.kind)} ${str(c.path)}` : '')).join(', '), PREVIEW_MAX);
    }
    if (item.type === 'web_search') return truncate(str(item.query), PREVIEW_MAX);
    return truncate(JSON.stringify(item.arguments ?? {}), PREVIEW_MAX);
  }

  function toolStart(item: Obj, out: SessionEvent[]): void {
    const type = str(item.type);
    if (!['command_execution', 'file_change', 'mcp_tool_call', 'web_search'].includes(type)) return;
    const id = str(item.id);
    if (started.has(id)) return;
    started.add(id);
    out.push({ type: 'tool_use', tool_use_id: id, name: toolName(item), input_preview: preview(item) });
  }

  function itemDone(item: Obj, out: SessionEvent[]): void {
    const type = str(item.type);
    if (type === 'agent_message') {
      const text = str(item.text).trim();
      if (text !== '') {
        lastMessage = text.slice(0, FINAL_TEXT_MAX);
        out.push({ type: 'text', text: lastMessage });
      }
      return;
    }
    if (type === 'error') {
      const message = str(item.message);
      if (message !== '') out.push({ type: 'stderr', text: truncate('[codex] ' + message, PREVIEW_MAX) });
      return;
    }
    if (!['command_execution', 'file_change', 'mcp_tool_call', 'web_search'].includes(type)) return;
    toolStart(item, out);
    const id = str(item.id);
    const status = str(item.status);
    const failed = status === 'failed' || status === 'declined' || (type === 'command_execution' && item.exit_code !== undefined && item.exit_code !== null && num(item.exit_code) !== 0);
    const content = type === 'command_execution' ? str(item.aggregated_output) : type === 'mcp_tool_call' ? str(isObj(item.error) ? item.error.message : JSON.stringify(item.result ?? '')) : '';
    out.push({ type: 'tool_result', tool_use_id: id, is_error: failed, content_preview: truncate(content, PREVIEW_MAX) });
    if (status === 'declined') {
      out.push({ type: 'permission_denied', tool_name: toolName(item), tool_use_id: id, reason_type: 'sandbox', message: truncate(`${toolName(item)} was declined: ${preview(item)}`, PREVIEW_MAX) });
    }
  }

  function finish(out: SessionEvent[], isError: boolean, text: string): void {
    if (resultSent) return;
    resultSent = true;
    const body = isError ? rewriteLimitMessage(text, now()) : text;
    out.push({
      type: 'result',
      subtype: isError ? 'error' : 'success',
      is_error: isError,
      result_text: truncate(body, RESULT_TEXT_MAX),
      num_turns: Math.max(1, turns),
      stop_reason: null,
      terminal_reason: null,
      duration_ms: Math.max(0, now() - startedAt),
      permission_denials: [],
      api_error_status: null,
      errors: isError ? [truncate(body, RESULT_TEXT_MAX)] : [],
    });
  }
}
