#!/usr/bin/env node
// Copies the pre-written test files (tests/**, mirrored at repo-relative paths) into a target repo.
// Usage: node tools/seed-tests.mjs <targetRepoDir> [--force]
import { cpSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';

const [, , target, flag] = process.argv;
if (!target) { console.log('usage: node tools/seed-tests.mjs <targetRepoDir> [--force]'); process.exit(2); }
const src = resolve(new URL('../tests', import.meta.url).pathname);
const out = resolve(target);
let copied = 0, skipped = 0;
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
for (const f of walk(src)) {
  const rel = relative(src, f);
  const dest = join(out, rel);
  if (existsSync(dest) && flag !== '--force') { skipped++; continue; }
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(f, dest);
  copied++;
}
console.log(`seeded ${copied} test files into ${out}` + (skipped ? ` (${skipped} already existed, left alone; use --force to overwrite)` : ''));
