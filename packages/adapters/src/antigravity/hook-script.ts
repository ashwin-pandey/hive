/**
 * Source of the PreToolUse hook that Antigravity runs before every tool call.
 * It is written to the account folder and run with node: `node hook.mjs <policyDir>`.
 * It enforces the same policy as Claude's allow and deny lists:
 *  - shell commands (run_command) must match an allowed Bash pattern and no denied one;
 *    compound commands (; & | < > ` $ ( ) newline) are only allowed on an exact literal match
 *  - file reads and edits must stay inside the workspace and match the Read/Edit patterns
 *  - every tool not listed here (browser, web, MCP, sub-agents, ...) is denied
 * Any error denies. Output is always one JSON object on stdout.
 */
export const HOOK_SCRIPT = String.raw`import { readFileSync, realpathSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, relative, resolve, isAbsolute } from 'node:path';

const policyDir = process.argv[2];
const reply = (decision, reason) => {
  process.stdout.write(JSON.stringify(reason ? { decision, reason } : { decision }));
  process.exit(0);
};
const deny = (reason) => reply('deny', 'Hive policy: ' + reason);

const SAFE = new Set(['finish', 'wait', 'wait_5_seconds', 'command_status', 'ask_question', 'ask_permission', 'ask_custom_permission', 'list_permissions', 'manage_task']);
const READ = /^(view_file|read_file|list_dir|grep_search|find_by_name|view_file_outline|view_code_item)$/;
const EDIT = /^(write_to_file|write_file|replace_file_content|multi_replace_file_content|sed_file|edit_file|delete_file|notebook_edit)$/;
const NEVER_ARGV0 = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'env', 'sudo', 'doas', 'su', 'eval', 'exec', 'xargs', 'nohup', 'timeout', 'ssh', 'scp', 'sftp', 'nc', 'ncat', 'curl', 'wget', 'gh']);
const META = /[;&|<>` + "`" + String.raw`$()\n\r\\]/;

function rules(list, tool) {
  const out = [];
  for (const s of list || []) {
    const m = /^(\w+)\(([\s\S]*)\)$/.exec(s);
    if (m && m[1] === tool) out.push(m[2]);
  }
  return out;
}
function bashMatch(pat, cmd) {
  return pat.endsWith('*') ? cmd.startsWith(pat.slice(0, -1)) : cmd === pat;
}
function globRe(g) {
  g = g.replace(/^\.\//, '');
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') { re += '.*'; i++; if (g[i + 1] === '/') i++; } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^$\{}()|[\]\\]/g, '\\$&');
  }
  return new RegExp('^' + re + '$');
}
function segments(cmd) {
  const parts = cmd.split(/[;&|\n` + "`" + String.raw`()<>]+|\$\(/).map((s) => s.trim()).filter(Boolean);
  return [cmd.trim(), ...parts.map((p) => p.replace(/^(\w+=\S*\s+)+/, ''))];
}
function checkBash(cmd, policy) {
  const denyPats = rules(policy.deny, 'Bash');
  const allowPats = rules(policy.allow, 'Bash');
  for (const seg of segments(cmd)) {
    if (denyPats.some((p) => bashMatch(p, seg))) deny('command is on the deny list: ' + seg.slice(0, 80));
    const argv0 = seg.split(/\s+/)[0] || '';
    if (NEVER_ARGV0.has(argv0.replace(/^.*\//, ''))) deny('command not permitted: ' + argv0);
  }
  const whole = cmd.trim();
  if (META.test(whole)) {
    if (allowPats.some((p) => !p.endsWith('*') && p === whole)) return;
    deny('compound or substituted shell commands are not allowed');
  }
  if (allowPats.some((p) => bashMatch(p, whole))) return;
  deny('command is not on the allow list: ' + whole.slice(0, 80));
}
function real(p) {
  let cur = p;
  const tail = [];
  while (!existsSync(cur)) { tail.unshift(cur.slice(dirname(cur).length)); const up = dirname(cur); if (up === cur) break; cur = up; }
  return realpathSync(cur) + tail.join('');
}
function pathsOf(args) {
  const out = [];
  for (const [k, v] of Object.entries(args || {})) {
    if (typeof v === 'string' && /path|file|dir|target/i.test(k) && v !== '') out.push(v);
  }
  return out;
}
function checkPaths(tool, args, cwd, root, policy, kind) {
  const paths = pathsOf(args);
  if (paths.length === 0) { if (kind === 'Edit') deny('edit without a target path'); return; }
  const allow = rules(policy.allow, kind).map(globRe);
  const denyR = rules(policy.deny, kind).map(globRe);
  for (const p of paths) {
    const abs = real(isAbsolute(p) ? p : resolve(cwd, p));
    const rel = relative(root, abs);
    if (rel.startsWith('..') || isAbsolute(rel)) deny(kind.toLowerCase() + ' outside the workspace: ' + p);
    if (denyR.some((r) => r.test(rel))) deny(kind.toLowerCase() + ' of a protected path: ' + rel);
    if (!allow.some((r) => r.test(rel))) deny(kind.toLowerCase() + ' of a path that is not allowed: ' + rel);
  }
}
function main(h) {
  const cwd = h.cwd;
  if (!cwd) deny('no working directory');
  const root = realpathSync(cwd);
  const key = createHash('sha256').update(root).digest('hex').slice(0, 24);
  let policy;
  try { policy = JSON.parse(readFileSync(policyDir + '/' + key + '.json', 'utf8')); } catch { deny('no policy for this workspace'); }
  const tool = (h.toolCall && h.toolCall.name) || '';
  const args = (h.toolCall && h.toolCall.args) || {};
  if (SAFE.has(tool)) return reply('allow');
  if (tool === 'run_command') { checkBash(String(args.CommandLine || ''), policy); return reply('allow'); }
  if (READ.test(tool)) { checkPaths(tool, args, cwd, root, policy, 'Read'); return reply('allow'); }
  if (EDIT.test(tool)) { checkPaths(tool, args, cwd, root, policy, 'Edit'); return reply('allow'); }
  deny('tool not permitted: ' + tool);
}
let input = '';
process.stdin.on('data', (d) => { input += d; });
process.stdin.on('end', () => {
  try { main(JSON.parse(input)); } catch (e) { deny('policy hook error: ' + (e && e.message ? e.message : e)); }
});
`;
