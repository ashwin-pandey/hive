// Reads the single QA_TEST_GLOBS constant from ports.ts (the only definition). Reference/validator use only.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../ports.ts', import.meta.url), 'utf8');
const m = src.match(/export const QA_TEST_GLOBS[^=]*=\s*\[([^\]]*)\]/);
if (!m) throw new Error('QA_TEST_GLOBS not found in ports.ts');
export const QA_TEST_GLOBS = [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1]);
