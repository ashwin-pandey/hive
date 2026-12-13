const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Validates the plan-review answer `{gaps: string[], ok: boolean}`; extra keys are ignored. */
export function validateReviewJson(
  raw: unknown,
): { ok: true; review: { gaps: string[]; ok: boolean } } | { ok: false; errors: string[] } {
  if (!isRecord(raw)) return { ok: false, errors: ['$: must be an object'] };

  const errors: string[] = [];
  if (raw.gaps === undefined) errors.push('$.gaps: required');
  else if (!isStringArray(raw.gaps)) errors.push('$.gaps: must be an array of strings');
  if (raw.ok === undefined) errors.push('$.ok: required');
  else if (typeof raw.ok !== 'boolean') errors.push('$.ok: must be a boolean');
  if (errors.length > 0) return { ok: false, errors };

  return { ok: true, review: { gaps: raw.gaps as string[], ok: raw.ok as boolean } };
}
