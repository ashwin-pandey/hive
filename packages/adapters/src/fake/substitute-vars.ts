export interface SubstituteContext {
  SESSION_ID: string;
  TASK_ID: string;
  RUN_ID: string;
}

const PATTERN = /\$\{(SESSION_ID|TASK_ID|RUN_ID)\}/g;

function substituteString(text: string, ctx: SubstituteContext): string {
  return text.replace(PATTERN, (_match, name: keyof SubstituteContext) => ctx[name]);
}

/**
 * Returns a copy of `value` with `${SESSION_ID}`, `${TASK_ID}` and `${RUN_ID}`
 * replaced inside every string (object keys are not substituted).
 * Non-string leaves are returned as they are. The input is never modified.
 */
export function substituteVars(value: unknown, ctx: SubstituteContext): unknown {
  if (typeof value === 'string') {
    return substituteString(value, ctx);
  }
  if (Array.isArray(value)) {
    return value.map((element) => substituteVars(element, ctx));
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      out[key] = substituteVars(inner, ctx);
    }
    return out;
  }
  return value;
}
