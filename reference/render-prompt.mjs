// Reference implementation of renderPrompt (see foundation/prompt-spec.md). Zero dependencies.
export const MARKER = '[truncated]';
export const KINDS = { planner: 'planner.md', plan_review: 'plan-review.md', plan_revise: 'plan-revise.md', builder: 'builder.md', qa: 'qa.md' };
export const SYSTEM_MARK = '<!-- SYSTEM -->';
export const USER_MARK = '<!-- USER -->';
const PLACEHOLDER = /\{\{([a-z][a-z0-9_]*)\}\}/g;

/** Parses the table between <!-- PLACEHOLDERS:BEGIN --> and <!-- PLACEHOLDERS:END --> in prompt-spec.md.
 *  Row: | name | type | max_chars | truncation | used_by | source |  (used_by is comma separated kinds). Returns Map name -> row. */
export function parsePlaceholderTable(markdown) {
  const a = markdown.indexOf('<!-- PLACEHOLDERS:BEGIN -->'), b = markdown.indexOf('<!-- PLACEHOLDERS:END -->');
  if (a < 0 || b < a) throw new Error('placeholder table markers not found');
  const table = new Map();
  for (const line of markdown.slice(a, b).split('\n')) {
    if (!line.startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.length !== 6 || cells[0] === 'name' || /^-+$/.test(cells[0])) continue;
    const [name, type, max, truncation, usedBy, source] = cells;
    const key = name.replace(/`/g, '');
    if (table.has(key)) throw new Error('duplicate placeholder row ' + key);
    table.set(key, { name: key, type, max: Number(max), truncation, used_by: usedBy.split(',').map((s) => s.trim()), source });
  }
  return table;
}

/** Splits a template into { system, user } raw texts (placeholders not yet replaced). */
export function splitTemplate(text) {
  const count = (m) => text.split('\n' + m + '\n').length - 1;
  if (count(SYSTEM_MARK) !== 1 || count(USER_MARK) !== 1) throw new Error('template needs exactly one SYSTEM marker line and one USER marker line');
  const s = text.indexOf('\n' + SYSTEM_MARK + '\n'), u = text.indexOf('\n' + USER_MARK + '\n');
  if (u < s) throw new Error('SYSTEM marker must come before USER marker');
  const strip = (x) => x.replace(/^\n+/, '').replace(/\n+$/, '');
  return { system: strip(text.slice(s + SYSTEM_MARK.length + 2, u)), user: strip(text.slice(u + USER_MARK.length + 2)) };
}

export function placeholdersOf(text) { return [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))]; }

export function normalize(value) {
  return value.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').replace(/\n+$/, '');
}

export function truncate(name, value, row) {
  if (value.length <= row.max) return value;
  if (row.truncation === 'error') throw new Error(`variable ${name} exceeds max ${row.max} (length ${value.length}, truncation error)`);
  const keep = row.max - MARKER.length - 1;
  if (row.truncation === 'head') {
    let cut = value.slice(0, keep);
    if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
    return cut + '\n' + MARKER;
  }
  let cut = value.slice(value.length - keep);
  if (/^[\uDC00-\uDFFF]/.test(cut)) cut = cut.slice(1);
  return MARKER + '\n' + cut;
}

/** templates: { [kind]: templateText }; table: Map from parsePlaceholderTable. Returns { system, user }. */
export function renderPrompt(kind, vars, { templates, table }) {
  if (!(kind in KINDS)) throw new Error('unknown prompt kind: ' + kind);
  const { system, user } = splitTemplate(templates[kind]);
  const needed = placeholdersOf(system + '\n' + user);
  for (const n of needed) if (!(n in vars)) throw new Error('missing variable: ' + n);
  for (const n of Object.keys(vars)) if (!needed.includes(n)) throw new Error('unexpected variable: ' + n);
  const values = {};
  for (const n of needed) {
    const row = table.get(n);
    if (!row) throw new Error('variable not in placeholder table: ' + n);
    if (typeof vars[n] !== 'string') throw new Error(`variable ${n} must be a string`);
    const v = normalize(vars[n]);
    if (v === '') throw new Error(`variable ${n} is empty (pass "(none)" for no content)`);
    values[n] = truncate(n, v, row);
  }
  const fill = (t) => t.replace(PLACEHOLDER, (_, n) => values[n]);
  return { system: fill(system), user: fill(user) };
}

/** Golden file layout: "=== SYSTEM ===\n" + system + "\n=== USER ===\n" + user + "\n". */
export const composeGolden = ({ system, user }) => `=== SYSTEM ===\n${system}\n=== USER ===\n${user}\n`;

/** Exact merge-conflict instruction used as the value of merge_instruction ('(none)' otherwise). */
export function mergeConflictInstruction(runId) {
  return `The run branch moved on and your last merge conflicted. Before any other step, run exactly \`git merge orch/${runId}/run\` in this worktree. If it reports conflicts, open each conflicted file and resolve it so that both the run branch changes and this task's changes are kept and no conflict markers remain. Do not run git add or git commit; the orchestrator completes the merge. Then continue the task as described.`;
}
