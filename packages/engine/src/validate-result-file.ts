import type { ResultFile } from '@orch/core/types';

const REQUIRED_KEYS = ['status', 'summary', 'files_changed', 'notes_for_memory', 'open_questions', 'assumptions'] as const;
const STATUS_VALUES: readonly unknown[] = ['done', 'blocked', 'needs_input'];
const LIST_KEYS = ['files_changed', 'notes_for_memory', 'open_questions', 'assumptions'] as const;
const KNOWN_KEYS: ReadonlySet<string> = new Set<string>(REQUIRED_KEYS);

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

/** Validates the text of `.orch/out/result.json` by hand. Lengths are never checked. */
export function validateResultFile(text: string): { ok: true; value: ResultFile } | { ok: false; errors: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['$: invalid JSON'] };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, errors: ['$: must be an object'] };
  }
  const obj = parsed as Record<string, unknown>;
  const has = (key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key);
  const errors: string[] = [];

  for (const key of REQUIRED_KEYS) {
    if (!has(key)) {
      errors.push(`$.${key}: required`);
      continue;
    }
    const v = obj[key];
    if (key === 'status') {
      if (!STATUS_VALUES.includes(v)) errors.push('$.status: not in enum [done, blocked, needs_input]');
    } else if (key === 'summary') {
      if (typeof v !== 'string' || v.length === 0) errors.push('$.summary: must be a non-empty string');
    } else if ((LIST_KEYS as readonly string[]).includes(key)) {
      if (!isStringArray(v)) errors.push(`$.${key}: must be an array of strings`);
    }
  }

  const openQuestions = obj.open_questions;
  if (obj.status === 'needs_input' && isStringArray(openQuestions) && openQuestions.length === 0) {
    errors.push('$.open_questions: needs_input requires at least one question');
  }

  for (const key of Object.keys(obj)) {
    if (!KNOWN_KEYS.has(key)) errors.push(`$.${key}: unexpected property`);
  }

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, value: parsed as ResultFile };
}
