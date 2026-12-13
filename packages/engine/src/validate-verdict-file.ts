import type { QaVerdict } from '@orch/core/types';

// Hand-written validator for `.orch/out/verdict.json`. Returns readable, path-prefixed errors
// (`$.findings[0].line: ...`) in a fixed order so the messages are stable for the UI and tests.
// Lengths are not checked. Bare '@orch/core' has no exports entry, so the core types come by subpath.

export type VerdictFileResult =
  | { ok: true; value: QaVerdict }
  | { ok: false; errors: string[] };

const VERDICT_VALUES = ['pass', 'fail'];
const SEVERITY_VALUES = ['info', 'low', 'medium', 'high'];
const TOP_KEYS = ['verdict', 'summary', 'findings', 'tests_added'];
const FINDING_KEYS = ['severity', 'file', 'line', 'reason'];

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0;
}

function isPositiveInteger(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0;
}

function hasKey(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function unexpectedKeys(obj: Record<string, unknown>, known: string[], prefix: string, errors: string[]): void {
  for (const key of Object.keys(obj)) {
    if (!known.includes(key)) errors.push(`${prefix}.${key}: unexpected property`);
  }
}

function checkFinding(item: unknown, i: number, errors: string[]): void {
  const p = `$.findings[${i}]`;
  if (!isPlainObject(item)) {
    errors.push(`${p}: must be an object`);
    return;
  }

  if (!hasKey(item, 'severity')) errors.push(`${p}.severity: required`);
  else if (!SEVERITY_VALUES.includes(item.severity as string)) {
    errors.push(`${p}.severity: not in enum [${SEVERITY_VALUES.join(', ')}]`);
  }

  if (!hasKey(item, 'file')) errors.push(`${p}.file: required`);
  else if (item.file !== null && typeof item.file !== 'string') {
    errors.push(`${p}.file: must be a string or null`);
  }

  if (!hasKey(item, 'line')) errors.push(`${p}.line: required`);
  else if (item.line !== null && !isPositiveInteger(item.line)) {
    errors.push(`${p}.line: must be a positive integer or null`);
  }

  if (!hasKey(item, 'reason')) errors.push(`${p}.reason: required`);
  else if (!isNonEmptyString(item.reason)) errors.push(`${p}.reason: must be a non-empty string`);

  unexpectedKeys(item, FINDING_KEYS, p, errors);
}

/** Validates the text of `.orch/out/verdict.json`. Returns the typed verdict or every error found. */
export function validateVerdictFile(text: string): VerdictFileResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['$: invalid JSON'] };
  }
  if (!isPlainObject(raw)) return { ok: false, errors: ['$: must be an object'] };

  const errors: string[] = [];

  if (!hasKey(raw, 'verdict')) errors.push('$.verdict: required');
  else if (!VERDICT_VALUES.includes(raw.verdict as string)) {
    errors.push(`$.verdict: not in enum [${VERDICT_VALUES.join(', ')}]`);
  }

  if (!hasKey(raw, 'summary')) errors.push('$.summary: required');
  else if (!isNonEmptyString(raw.summary)) errors.push('$.summary: must be a non-empty string');

  if (!hasKey(raw, 'findings')) errors.push('$.findings: required');
  else if (!Array.isArray(raw.findings)) errors.push('$.findings: must be an array');
  else raw.findings.forEach((item: unknown, i: number) => checkFinding(item, i, errors));

  if (!hasKey(raw, 'tests_added')) errors.push('$.tests_added: required');
  else if (!Array.isArray(raw.tests_added) || !raw.tests_added.every((t) => typeof t === 'string')) {
    errors.push('$.tests_added: must be an array of strings');
  }

  unexpectedKeys(raw, TOP_KEYS, '$', errors);

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: raw as unknown as QaVerdict };
}
