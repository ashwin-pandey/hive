#!/usr/bin/env node
// Lints task cards. Usage (from repo root): node tools/lint-cards.mjs [tasksDir]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--')) ?? 'tasks';
const flag = (n) => (args.find((a) => a.startsWith('--' + n + '=')) ?? '').split('=')[1]?.split(',').filter(Boolean) ?? [];
const onlyPrefixes = flag('prefix'), ignoreMissing = flag('ignore-missing-deps');
const wanted = (id) => !onlyPrefixes.length || onlyPrefixes.some((p) => String(id).startsWith(p + '-'));
const SECTIONS = ['# Goal', '# Read first', '# Files', '# Interface', '# Behavior', '# Examples', '# Do not', '# If blocked'];
const errors = [];
const cards = new Map();

for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
  const text = readFileSync(join(dir, f), 'utf8');
  const m = text.match(/^```json card\n([\s\S]*?)\n```/m);
  if (!m) { errors.push(`${f}: no json card block`); continue; }
  let meta;
  try { meta = JSON.parse(m[1]); } catch (e) { errors.push(`${f}: card JSON invalid: ${e.message}`); continue; }
  const e = (msg) => { if (wanted(meta.id ?? f.replace(/\.md$/, ''))) errors.push(`${meta.id ?? f}: ${msg}`); };
  if (!meta.id || !/^[A-Z]+-\d{3}$/.test(meta.id)) e('id must look like C-012');
  if (cards.has(meta.id)) e('duplicate id');
  cards.set(meta.id, { meta, text, f });
  if (!meta.title) e('missing title');
  if (!['haiku', 'sonnet'].includes(meta.model)) e('model must be haiku or sonnet');
  for (const k of ['allow_edit', 'readonly', 'test_files', 'exit', 'deps']) if (!Array.isArray(meta[k])) e(`${k} must be an array`);
  if (Array.isArray(meta.allow_edit) && (meta.allow_edit.length < 1 || meta.allow_edit.length > 3)) e('allow_edit must list 1 to 3 paths');
  if (Array.isArray(meta.test_files) && meta.test_files.length > 2) e('test_files at most 2');
  if (Array.isArray(meta.exit)) {
    if (meta.exit.length < 1) e('exit needs at least one command');
    for (const c of meta.exit) if (!Array.isArray(c) || !c.every((s) => typeof s === 'string')) e('exit entries must be arrays of strings (argv)');
  }
  if (Array.isArray(meta.allow_edit) && Array.isArray(meta.readonly) && meta.allow_edit.some((p) => meta.readonly.includes(p))) e('allow_edit overlaps readonly');
  if (Array.isArray(meta.allow_edit) && Array.isArray(meta.test_files) && meta.allow_edit.some((p) => meta.test_files.includes(p))) e('allow_edit overlaps test_files');
  if (!(meta.max_turns > 0 && meta.max_turns <= 40)) e('max_turns must be 1..40');
  if (!(meta.max_minutes > 0 && meta.max_minutes <= 15)) e('max_minutes must be 1..15');
  for (const s of SECTIONS) if (!text.includes('\n' + s + '\n') && !text.includes('\n' + s + ' ')) e(`missing section "${s}"`);
  if (text.split('\n').length > 220) e('card longer than 220 lines');
  if (!/->|=>|→/.test(text.split('# Examples')[1] ?? '')) e('Examples must show input -> output');
  if (/see section|see the design|as described in|refer to the doc/i.test(text)) e('copy spec text into the card; do not refer to other documents');
  if (meta.model === 'haiku' && /\b(TODO|TBD|decide|choose a design)\b/i.test(text)) e('card contains an open decision (TODO/TBD/decide)');
}
for (const { meta } of cards.values()) for (const d of meta.deps ?? []) if (!cards.has(d) && wanted(meta.id) && !ignoreMissing.some((p) => d.startsWith(p + '-'))) errors.push(`${meta.id}: dep ${d} does not exist`);
// cycle check
const state = new Map();
const visit = (id, path) => {
  if (!cards.has(id)) return;
  if (state.get(id) === 2) return; if (state.get(id) === 1) { errors.push('dependency cycle: ' + [...path, id].join(' -> ')); return; }
  state.set(id, 1); for (const d of cards.get(id)?.meta.deps ?? []) if (cards.has(d)) visit(d, [...path, id]); state.set(id, 2);
};
for (const id of cards.keys()) visit(id, []);
// two cards may not edit the same file unless one depends on the other (directly or indirectly)
const reach = (a, b, seen = new Set()) => { if (a === b) return true; if (seen.has(a)) return false; seen.add(a); return (cards.get(a)?.meta.deps ?? []).some((d) => reach(d, b, seen)); };
const owners = new Map();
for (const { meta } of cards.values()) for (const p of meta.allow_edit ?? []) { (owners.get(p) ?? owners.set(p, []).get(p)).push(meta.id); }
for (const [p, ids] of owners) for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (!reach(ids[i], ids[j]) && !reach(ids[j], ids[i]) && (wanted(ids[i]) || wanted(ids[j]))) errors.push(`${p} is edited by ${ids[i]} and ${ids[j]} with no dependency between them`);

import { existsSync } from 'node:fs';
for (const { meta } of cards.values()) if (wanted(meta.id)) for (const t of meta.test_files ?? []) if (existsSync('tests') && !existsSync(join('tests', t))) errors.push(`${meta.id}: test file tests/${t} is not written yet`);
console.log(`${cards.size} cards, ${errors.length} problems`);
for (const x of errors) console.log(' - ' + x);
process.exit(errors.length ? 1 : 0);
