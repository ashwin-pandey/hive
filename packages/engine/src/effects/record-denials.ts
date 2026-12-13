import type { EffectCtx } from '../effect-types';

/** Sets last_failure to the unique denied tool names, in first-seen order. */
export function recordDenials(ec: EffectCtx): void {
  const names = new Set<string>();
  for (const d of ec.params.denials ?? []) names.add(d.tool_name);
  ec.patch.last_failure = 'Permission denied for: ' + [...names].join(', ') + '. Adjust the task or retry.';
}
