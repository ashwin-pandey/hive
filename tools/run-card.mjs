#!/usr/bin/env node
// Bootstrap runner: executes task cards with headless Claude Code, no questions, no permission prompts.
// Usage (from the project repo root):
//   node tools/run-card.mjs <cardId>            run one card
//   node tools/run-card.mjs --all [--parallel N] run every card whose dependencies are done
//   node tools/run-card.mjs <cardId> --dry       print the command without running it
// No dependencies. Node 22+.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync, appendFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';

const REPO = process.cwd();
const TOOLS = join(REPO, 'tools');
const TASKS = join(REPO, 'tasks');
const STATUS = join(TASKS, 'status.json');
const cfg = { gitUser: 'orchestrator-runner', gitEmail: 'runner@orch.invalid', baseBranch: 'main', worktrees: resolve(REPO, '..', '.orch-wt'), ...readJson(join(TOOLS, 'runner.config.json'), {}) };
const UNIVERSAL = readFileSync(join(TOOLS, 'universal.md'), 'utf8');

function readJson(p, fallback) { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fallback; } }
function git(args, cwd = REPO, extra = {}) { return spawnSync('git', args, { cwd, encoding: 'utf8', env: cleanEnv(), ...extra }); }
function cleanEnv() {
  const e = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '/usr/bin/false' };
  delete e.GH_TOKEN; delete e.GITHUB_TOKEN;
  return e;
}
function tail(s, n = 60) { return String(s || '').split('\n').slice(-n).join('\n'); }
function globToRegExp(g) {
  let r = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') { if (g[i + 1] === '*') { r += '.*'; i++; if (g[i + 1] === '/') i++; } else r += '[^/]*'; }
    else if (c === '?') r += '[^/]';
    else r += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + r + '$');
}
const inGlobs = (p, globs) => globs.some((g) => globToRegExp(g).test(p));

export function loadCards() {
  const cards = new Map();
  for (const f of readdirSync(TASKS)) {
    if (!f.endsWith('.md')) continue;
    const text = readFileSync(join(TASKS, f), 'utf8');
    const m = text.match(/^```json card\n([\s\S]*?)\n```/m);
    if (!m) continue;
    const meta = JSON.parse(m[1]);
    cards.set(meta.id, { meta, text, file: f });
  }
  return cards;
}
const loadStatus = () => readJson(STATUS, {});
function saveStatus(s) { writeFileSync(STATUS, JSON.stringify(s, null, 2) + '\n'); }

async function withLock(fn) {
  const lock = join(TASKS, '.lock');
  for (let i = 0; i < 600; i++) {
    try { writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; } catch { await new Promise((r) => setTimeout(r, 200)); }
  }
  try { return await fn(); } finally { rmSync(lock, { force: true }); }
}

function runArgv(argv, cwd, timeoutMs) {
  const r = spawnSync(argv[0], argv.slice(1), { cwd, encoding: 'utf8', timeout: timeoutMs, env: cleanEnv(), maxBuffer: 20 * 1024 * 1024 });
  return { ok: r.status === 0, out: tail((r.stdout || '') + (r.stderr || '')), code: r.status, timedOut: r.error?.code === 'ETIMEDOUT' };
}

function claudeArgs(card, model, prompt) {
  return ['-p', prompt, '--model', model, '--permission-mode', 'dontAsk', '--permission-prompts', 'none',
    '--allowedTools', 'Read', 'Edit', 'Write', 'Bash(pnpm *)', 'Bash(git status*)', 'Bash(git diff*)',
    '--disallowedTools', 'Bash(git push*)', 'Bash(git commit*)', 'Bash(git add*)', 'Bash(curl*)', 'Bash(wget*)', 'Bash(rm *)',
    '--append-system-prompt', UNIVERSAL, '--setting-sources', 'project', '--disable-slash-commands', '--strict-mcp-config',
    '--max-turns', String(card.meta.max_turns ?? 30), '--output-format', 'json'];
}

function runClaude(card, model, prompt, cwd) {
  return new Promise((resolveP) => {
    const env = cleanEnv();
    if (cfg.claudeConfigDir) env.CLAUDE_CONFIG_DIR = cfg.claudeConfigDir.replace(/^~/, process.env.HOME);
    const p = spawn('claude', claudeArgs(card, model, prompt), { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    const killer = setTimeout(() => p.kill('SIGKILL'), (card.meta.max_minutes ?? 10) * 60_000);
    p.on('close', (code) => {
      clearTimeout(killer);
      let json = null; try { json = JSON.parse(out); } catch { /* keep null */ }
      resolveP({ code, json, err: tail(err, 20), denials: json?.permission_denials?.length ?? 0 });
    });
  });
}

function changedFiles(wt) {
  const r = git(['status', '--porcelain', '--untracked-files=all'], wt);
  return r.stdout.split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^"|"$/g, ''));
}

async function attemptCard(card, model, extra, wt) {
  const m = card.meta;
  const prompt = card.text + (extra ? `\n\n# Previous attempt failed\n${extra}\nFix the problem and stop when the exit commands would pass.\n` : '');
  const res = await runClaude(card, model, prompt, wt);
  const blocked = join(wt, '.orch/out/BLOCKED.md');
  if (existsSync(blocked)) return { ok: false, why: 'agent wrote BLOCKED.md: ' + readFileSync(blocked, 'utf8').slice(0, 400), res };
  if (res.code !== 0 || !res.json || res.json.is_error) return { ok: false, why: 'agent session failed: ' + (res.json?.result || res.err || 'no output'), res };
  const files = changedFiles(wt).filter((f) => !f.startsWith('.orch/'));
  if (files.length === 0) return { ok: false, why: 'empty diff: the card changed nothing', res };
  const outside = files.filter((f) => !inGlobs(f, m.allow_edit));
  if (outside.length) return { ok: false, why: 'files changed outside allow_edit: ' + outside.join(', '), res };
  const protectedHit = files.filter((f) => inGlobs(f, [...(m.readonly ?? []), ...(m.test_files ?? [])]));
  if (protectedHit.length) return { ok: false, why: 'read-only or test files changed: ' + protectedHit.join(', '), res };
  for (const argv of m.exit) {
    const r = runArgv(argv, wt, (m.max_minutes ?? 10) * 60_000);
    if (!r.ok) return { ok: false, why: `exit check failed: ${argv.join(' ')}\n${r.out}`, res };
  }
  return { ok: true, files, res };
}

export async function runCard(id, { dry = false } = {}) {
  const cards = loadCards();
  const card = cards.get(id);
  if (!card) throw new Error('unknown card ' + id);
  const status = loadStatus();
  if (status[id]?.state === 'done') return { id, state: 'done', skipped: true };
  const undone = (card.meta.deps ?? []).filter((d) => loadStatus()[d]?.state !== 'done');
  if (undone.length) return { id, state: 'waiting', undone };
  const models = card.meta.model === 'sonnet' ? ['sonnet', 'sonnet'] : ['haiku', 'haiku', 'sonnet'];
  const wt = join(cfg.worktrees, id);
  const branch = `card/${id}`;
  if (dry) { console.log(`[dry] ${id} in ${wt} on ${branch}\nclaude ${claudeArgs(card, models[0], '<card text>').slice(2).join(' ').slice(0, 400)}...`); return { id, state: 'dry' }; }

  mkdirSync(cfg.worktrees, { recursive: true });
  if (existsSync(wt)) { git(['worktree', 'remove', '--force', wt]); }
  git(['branch', '-D', branch]);
  let r = git(['worktree', 'add', '-b', branch, wt, cfg.baseBranch]);
  if (r.status !== 0) throw new Error('worktree add failed: ' + r.stderr);
  const exclude = git(['rev-parse', '--git-path', 'info/exclude'], wt).stdout.trim();
  mkdirSync(dirname(resolve(wt, exclude)), { recursive: true });
  appendFileSync(resolve(wt, exclude), '\n.orch/\nnode_modules/\n');
  mkdirSync(join(wt, '.orch/out'), { recursive: true });

  for (const argv of card.meta.setup ?? []) {
    const s = runArgv(argv, wt, 600_000);
    if (!s.ok) return fail(id, status, 'setup failed: ' + argv.join(' ') + '\n' + s.out, wt, branch);
  }
  for (const t of card.meta.test_files ?? []) if (!existsSync(join(wt, t))) return fail(id, status, 'test file missing: ' + t, wt, branch);

  let extra = '', last = null, attempts = 0, denials = 0;
  for (const model of models) {
    attempts++;
    if (attempts > 1) { git(['checkout', '--', '.'], wt); git(['clean', '-fdq', '-e', '.orch', '-e', 'node_modules'], wt); rmSync(join(wt, '.orch/out'), { recursive: true, force: true }); mkdirSync(join(wt, '.orch/out'), { recursive: true }); }
    const a = await attemptCard(card, model, extra, wt);
    denials += a.res?.denials ?? 0;
    console.log(`[${id}] attempt ${attempts} (${model}): ${a.ok ? 'pass' : 'fail'} turns=${a.res?.json?.num_turns ?? '?'} denials=${a.res?.denials ?? '?'} cost=$${(a.res?.json?.total_cost_usd ?? 0).toFixed(4)}`);
    if (a.ok) { last = a; break; }
    extra = a.why; last = a;
  }
  if (!last.ok) return fail(id, status, last.why, wt, branch, attempts, denials);

  const addList = last.files;
  git(['add', '--', ...addList], wt);
  const c = git(['-c', 'core.hooksPath=/dev/null', '-c', `user.name=${cfg.gitUser}`, '-c', `user.email=${cfg.gitEmail}`, 'commit', '--no-verify', '-q', '-m', `card(${id}): ${card.meta.title}`], wt);
  if (c.status !== 0) return fail(id, status, 'commit failed: ' + c.stderr, wt, branch, attempts, denials);
  const merged = await withLock(() => {
    const m = git(['-c', `user.name=${cfg.gitUser}`, '-c', `user.email=${cfg.gitEmail}`, 'merge', '--no-ff', '--no-edit', branch]);
    if (m.status !== 0) { git(['merge', '--abort']); return m; }
    const s = loadStatus(); s[id] = { state: 'done', attempts, denials, sha: git(['rev-parse', 'HEAD']).stdout.trim() }; saveStatus(s);
    return m;
  });
  if (merged.status !== 0) return fail(id, status, 'merge into main failed: ' + merged.stderr, wt, branch, attempts, denials);
  git(['worktree', 'remove', '--force', wt]); git(['branch', '-D', branch]);
  return { id, state: 'done', attempts, denials };
}

function fail(id, _status, why, wt, branch, attempts = 0, denials = 0) {
  mkdirSync(join(TASKS, 'blocked'), { recursive: true });
  writeFileSync(join(TASKS, 'blocked', id + '.md'), `# ${id} blocked\n\nAttempts: ${attempts}\n\n${why}\n`);
  withLock(() => { const s = loadStatus(); s[id] = { state: 'blocked', attempts, denials }; saveStatus(s); });
  console.log(`[${id}] BLOCKED: ${String(why).split('\n')[0]}`);
  return { id, state: 'blocked', why };
}

async function runAll(parallel) {
  const cards = loadCards();
  const running = new Set();
  const results = [];
  const started = new Set();
  const isReady = (c) => (c.meta.deps ?? []).every((d) => loadStatus()[d]?.state === 'done');
  for (;;) {
    const st = loadStatus();
    const next = [...cards.values()].filter((c) => !started.has(c.meta.id) && !st[c.meta.id] && isReady(c));
    while (running.size < parallel && next.length) {
      const c = next.shift(); started.add(c.meta.id);
      const p = runCard(c.meta.id).then((r) => { results.push(r); running.delete(p); });
      running.add(p);
    }
    if (running.size === 0) break;
    await Promise.race(running);
  }
  console.log(JSON.stringify(results.map((r) => ({ id: r.id, state: r.state })), null, 1));
}

const argv = process.argv.slice(2);
if (argv[0] === '--all') {
  const i = argv.indexOf('--parallel');
  await runAll(i >= 0 ? Number(argv[i + 1]) : 2);
} else if (argv[0]) {
  const r = await runCard(argv[0], { dry: argv.includes('--dry') });
  console.log(JSON.stringify(r));
  process.exit(r.state === 'done' || r.state === 'dry' ? 0 : 1);
} else {
  console.log('usage: node tools/run-card.mjs <cardId> | --all [--parallel N] | <cardId> --dry');
}
