// Reference implementation of the Claude adapter's PURE parts (no process spawning). Binding behavior is in
// foundation/adapter-spec.md; the real code (packages/adapters/src/claude/*.ts) must produce identical output.
// Exports: normalizeStream, normalizeStderr, newSummary, ingest, tokenSummary, buildArgv, buildEnv, classifyOutcome,
//          runScenario (the fake adapter's step interpreter).
export const PREVIEW_MAX = 500;
export const RESULT_TEXT_MAX = 2000;
export const FINAL_TEXT_MAX = 1048576;
export const STDERR_EVENT_MAX = 200;
export const STDERR_LINE_MAX = 2000;
export const PROMPT_MAX_BYTES = 200000;
export const RANK = { allowed: 0, allowed_warning: 1, rejected: 2 };
const FIVE_HOURS_MS = 18000000;

const trunc = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const toMs = (sec) => (typeof sec === 'number' && Number.isFinite(sec) ? Math.round(sec * 1000) : null);
const normStatus = (s) => (typeof s !== 'string' ? null : s in RANK ? s : 'allowed_warning');

function normWindow(w) {
  if (!w || typeof w !== 'object') return null;
  return { utilization: num(w.utilization), resets_at: toMs(w.resetsAt), status: normStatus(w.status) };
}

export function newSummary() {
  return {
    provider_session_id: null, model: null, result: null, usage: null, latest_rate: null, worst_rate_status: null,
    rejected_resets_at: null, denials: [], final_text: null, tokens: null, _msg_usage: new Map(),
  };
}

/** Fold one normalized SessionEvent into the summary. */
export function ingest(sum, ev) {
  switch (ev.type) {
    case 'init': sum.provider_session_id = ev.provider_session_id; sum.model = ev.model; break;
    case 'text': sum.final_text = ev.text.slice(0, FINAL_TEXT_MAX); break;
    case 'permission_denied':
      if (!sum.denials.some((d) => d.tool_use_id === ev.tool_use_id)) sum.denials.push({ tool_name: ev.tool_name, tool_use_id: ev.tool_use_id });
      break;
    case 'rate_limit': {
      sum.latest_rate = ev;
      if (!sum.worst_rate_status || RANK[ev.status] > RANK[sum.worst_rate_status]) sum.worst_rate_status = ev.status;
      const rej = [ev.five_hour, ev.seven_day].filter((w) => w && w.status === 'rejected' && w.resets_at !== null).map((w) => w.resets_at);
      if (!rej.length && ev.status === 'rejected' && ev.resets_at !== null) rej.push(ev.resets_at);
      for (const r of rej) if (sum.rejected_resets_at === null || r > sum.rejected_resets_at) sum.rejected_resets_at = r;
      break;
    }
    case 'usage': sum.usage = ev; break;
    case 'result':
      sum.result = ev;
      for (const d of ev.permission_denials) if (!sum.denials.some((x) => x.tool_use_id === d.tool_use_id)) sum.denials.push(d);
      break;
    default: break;
  }
}

export function tokenSummary(sum) {
  if (sum.usage) {
    const u = sum.usage;
    return { tokens_in: u.input_tokens + u.cache_creation_tokens + u.cache_read_tokens, tokens_out: u.output_tokens,
      input_tokens: u.input_tokens, cache_creation_tokens: u.cache_creation_tokens, cache_read_tokens: u.cache_read_tokens, cost_usd: u.cost_usd };
  }
  let i = 0, cc = 0, cr = 0, o = 0;
  for (const u of sum._msg_usage.values()) { i += u.input; cc += u.cc; cr += u.cr; o += u.out; }
  return { tokens_in: i + cc + cr, tokens_out: o, input_tokens: i, cache_creation_tokens: cc, cache_read_tokens: cr, cost_usd: null };
}

function contentPreview(c) {
  if (typeof c === 'string') return trunc(c, PREVIEW_MAX);
  if (Array.isArray(c)) return trunc(c.filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n'), PREVIEW_MAX);
  return '';
}

/** One parsed stdout JSON object -> SessionEvent[] (also updates sum). */
export function normalizeLine(o, sum) {
  const out = [];
  if (!o || typeof o !== 'object') return out;
  if (o.type === 'system' && o.subtype === 'init') {
    out.push({ type: 'init', provider_session_id: String(o.session_id ?? ''), model: String(o.model ?? ''), cwd: String(o.cwd ?? ''),
      permission_mode: String(o.permissionMode ?? ''), claude_code_version: String(o.claude_code_version ?? '') });
  } else if (o.type === 'system' && o.subtype === 'permission_denied') {
    out.push({ type: 'permission_denied', tool_name: String(o.tool_name ?? ''), tool_use_id: String(o.tool_use_id ?? ''),
      reason_type: String(o.decision_reason_type ?? ''), message: trunc(String(o.message ?? ''), PREVIEW_MAX) });
  } else if (o.type === 'assistant' && o.message && Array.isArray(o.message.content)) {
    const u = o.message.usage;
    if (o.message.id && u) sum._msg_usage.set(o.message.id, { input: u.input_tokens ?? 0, cc: u.cache_creation_input_tokens ?? 0, cr: u.cache_read_input_tokens ?? 0, out: u.output_tokens ?? 0 });
    for (const b of o.message.content) {
      if (b.type === 'text' && typeof b.text === 'string' && b.text.trim() !== '') out.push({ type: 'text', text: b.text });
      else if (b.type === 'tool_use') out.push({ type: 'tool_use', tool_use_id: String(b.id ?? ''), name: String(b.name ?? ''), input_preview: trunc(JSON.stringify(b.input ?? {}), PREVIEW_MAX) });
    }
  } else if (o.type === 'user' && o.message && Array.isArray(o.message.content)) {
    for (const b of o.message.content) if (b.type === 'tool_result') out.push({ type: 'tool_result', tool_use_id: String(b.tool_use_id ?? ''), is_error: b.is_error === true, content_preview: contentPreview(b.content) });
  } else if (o.type === 'rate_limit_event' && o.rate_limit_info) {
    const i = o.rate_limit_info;
    const w5 = normWindow(i.unifiedWindows?.five_hour), w7 = normWindow(i.unifiedWindows?.seven_day);
    let status = normStatus(i.status) ?? 'allowed';
    for (const s of [w5?.status, w7?.status]) if (s && RANK[s] > RANK[status]) status = s;
    out.push({ type: 'rate_limit', status, rate_limit_type: typeof i.rateLimitType === 'string' ? i.rateLimitType : null, resets_at: toMs(i.resetsAt), five_hour: w5, seven_day: w7 });
  } else if (o.type === 'result') {
    const u = o.usage ?? {};
    const mu = o.modelUsage && typeof o.modelUsage === 'object' ? Object.keys(o.modelUsage) : [];
    out.push({ type: 'usage', model: mu.length ? mu[0] : (sum.model || null), input_tokens: u.input_tokens ?? 0, cache_creation_tokens: u.cache_creation_input_tokens ?? 0,
      cache_read_tokens: u.cache_read_input_tokens ?? 0, output_tokens: u.output_tokens ?? 0, cost_usd: num(o.total_cost_usd) });
    const text = typeof o.result === 'string' ? o.result : '';
    out.push({ type: 'result', subtype: String(o.subtype ?? ''), is_error: o.is_error === true, result_text: trunc(text, RESULT_TEXT_MAX), num_turns: num(o.num_turns) ?? 0,
      stop_reason: typeof o.stop_reason === 'string' ? o.stop_reason : null, terminal_reason: typeof o.terminal_reason === 'string' ? o.terminal_reason : null,
      duration_ms: num(o.duration_ms) ?? 0, permission_denials: (Array.isArray(o.permission_denials) ? o.permission_denials : []).map((d) => ({ tool_name: String(d.tool_name ?? ''), tool_use_id: String(d.tool_use_id ?? '') })),
      api_error_status: num(o.api_error_status), errors: Array.isArray(o.errors) ? o.errors.map(String) : [] });
    sum.final_text = text.slice(0, FINAL_TEXT_MAX);
  }
  for (const e of out) ingest(sum, e);
  if (o.type === 'result') sum.final_text = (typeof o.result === 'string' ? o.result : '').slice(0, FINAL_TEXT_MAX);
  return out;
}

/** Whole stdout text -> { events, summary, parse_errors }. Framing: split on \n, final partial line is parsed if non-empty. */
export function normalizeStream(text) {
  const sum = newSummary(); const events = []; let parse_errors = 0;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    let o;
    try { o = JSON.parse(line); } catch { parse_errors++; events.push({ type: 'stderr', text: trunc('[stdout non-json] ' + line, STDERR_LINE_MAX) }); continue; }
    events.push(...normalizeLine(o, sum));
  }
  sum.tokens = tokenSummary(sum);
  return { events, summary: sum, parse_errors };
}

export function normalizeStderr(text) {
  const lines = text.split('\n').filter((l) => l.trim() !== '');
  return lines.slice(0, STDERR_EVENT_MAX).map((l) => ({ type: 'stderr', text: trunc(l, STDERR_LINE_MAX) }));
}

// ---- argv and env ------------------------------------------------------------------------------------
export function buildArgv(req) {
  const prompt = req.prompt.startsWith('-') ? '\n' + req.prompt : req.prompt;
  const argv = ['-p', prompt, '--model', req.model, '--output-format', 'stream-json', '--verbose',
    '--permission-mode', 'dontAsk', '--permission-prompts', 'none'];
  if (req.system !== '') argv.push('--append-system-prompt', req.system);
  argv.push('--setting-sources', 'user');
  if (req.policy.settingsPath !== '') argv.push('--settings', req.policy.settingsPath);
  argv.push('--disable-slash-commands', '--strict-mcp-config', '--max-turns', String(req.limits.maxTurns));
  if (req.policy.allowedTools.length) argv.push('--allowedTools', ...req.policy.allowedTools);
  if (req.policy.disallowedTools.length) argv.push('--disallowedTools', ...req.policy.disallowedTools);
  return argv;
}

const ENV_OVERRIDE_OK = /^(ORCH_[A-Z0-9_]+|TZ|LANG|LC_ALL)$/;
export function buildEnv(req, cfg) {
  for (const k of Object.keys(req.env)) if (!ENV_OVERRIDE_OK.test(k)) throw new Error('bad_env: ' + k);
  return { PATH: cfg.path, HOME: cfg.home, CLAUDE_CONFIG_DIR: req.accountConfigDir, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '/usr/bin/false', NO_COLOR: '1',
    ...(req.gitIdentity ? { GIT_AUTHOR_NAME: req.gitIdentity.name, GIT_COMMITTER_NAME: req.gitIdentity.name, GIT_AUTHOR_EMAIL: req.gitIdentity.email, GIT_COMMITTER_EMAIL: req.gitIdentity.email } : {}), ...req.env };
}

// ---- outcome classification --------------------------------------------------------------------------------
/** input: { role, now, spawn_failed, cancel_reason, exit_code, signal, summary, limit_message, file:{state,result_status,verdict} } */
export function classifyOutcome(inp) {
  const S = inp.summary;
  const base = { result_status: null, verdict: null, limit: null };
  if (inp.spawn_failed) return { ...base, outcome: 'crashed', exit_reason: 'spawn_failed', rule: 'R0a' };
  const cr = inp.cancel_reason;
  if (cr === 'timeout') return { ...base, outcome: 'crashed', exit_reason: 'timeout', rule: 'R0b' };
  if (cr === 'cancel') return { ...base, outcome: 'crashed', exit_reason: 'killed_cancel', rule: 'R0c' };
  if (cr === 'skip') return { ...base, outcome: 'crashed', exit_reason: 'killed_skip', rule: 'R0c' };
  if (cr === 'run_cancel') return { ...base, outcome: 'crashed', exit_reason: 'killed_run_cancel', rule: 'R0c' };
  if (cr === 'shutdown' || cr === 'reap') return { ...base, outcome: 'crashed', exit_reason: 'reaped', rule: 'R0d' };
  const exit_reason = inp.signal ? 'signal' : 'exited';
  const fileValid = inp.file.state === 'valid';
  const r = S.result;
  // R1 limit
  const msg = r && r.is_error ? inp.limit_message : null;
  if (S.worst_rate_status === 'rejected' || msg) {
    const resets = (msg && msg.resets_at) ?? S.rejected_resets_at ?? S.latest_rate?.five_hour?.resets_at ?? (inp.now + FIVE_HOURS_MS);
    return { ...base, outcome: 'limit_hit', exit_reason, limit: { resets_at: resets }, rule: 'R1' };
  }
  // R2 permission
  const doneFile = fileValid && (inp.role === 'qa' ? inp.file.verdict !== null : inp.role === 'planner' ? true : inp.file.result_status === 'done');
  if (S.denials.length > 0 && !doneFile) return { ...base, outcome: 'permission_blocked', exit_reason, rule: 'R2' };
  // R3 crash
  if (!fileValid && (inp.signal || (inp.exit_code !== 0 && !r))) return { ...base, outcome: 'crashed', exit_reason, rule: 'R3' };
  // R4 max turns
  if (r && r.subtype === 'error_max_turns') return { ...base, outcome: 'incomplete', exit_reason, rule: 'R4' };
  // R5 provider error
  if (r && r.is_error) return { ...base, outcome: 'failed', exit_reason, rule: 'R5' };
  // R6 no valid file
  if (!fileValid) return { ...base, outcome: 'incomplete', exit_reason, rule: 'R6' };
  // R7 done
  return { ...base, outcome: 'done', exit_reason, result_status: inp.role === 'builder' ? inp.file.result_status : null, verdict: inp.role === 'qa' ? inp.file.verdict : null, rule: 'R7' };
}

// ---- fake adapter step interpreter (virtual time) -----------------------------------------------------------
const subst = (v, ctx) => (typeof v === 'string' ? v.replace(/\$\{(SESSION_ID|TASK_ID|RUN_ID)\}/g, (_, k) => ctx[k]) : Array.isArray(v) ? v.map((x) => subst(x, ctx)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, subst(x, ctx)])) : v);

/** steps: parsed JSONL lines. req: { limits:{timeoutMs}, sessionId, taskId, runId }. Returns the same shape a real run yields. */
export function runScenario(steps, req) {
  const ctx = { SESSION_ID: req.sessionId, TASK_ID: req.taskId ?? '', RUN_ID: req.runId };
  const sum = newSummary(); const events = []; const files = {};
  let t = 0, exit_code = 0, signal = null, cancel_reason = null;
  for (const raw of steps) {
    const s = subst(raw, ctx);
    if (s.op === 'emit') { events.push(s.event); ingest(sum, s.event); if (s.event.type === 'result') sum.final_text = s.event.result_text; }
    else if (s.op === 'write_file') files[s.path] = typeof s.content === 'string' ? s.content : JSON.stringify(s.content, null, 2);
    else if (s.op === 'sleep') { if (t + s.ms >= req.limits.timeoutMs) { t = req.limits.timeoutMs; cancel_reason = 'timeout'; break; } t += s.ms; }
    else if (s.op === 'exit') { exit_code = s.code; signal = s.signal ?? null; break; }
    if (t >= req.limits.timeoutMs) { cancel_reason = 'timeout'; break; }
  }
  if (cancel_reason === 'timeout') { exit_code = null; signal = 'SIGTERM'; }
  sum.tokens = tokenSummary(sum);
  return { events, files, exit_code, signal, cancel_reason, spawn_failed: false, summary: sum, duration_ms: t };
}
