// One-line instruction telling an agent why its output file was not accepted (engine-spec section 5.2).

export type FormatCause =
  | { type: 'missing' }
  | { type: 'invalid'; errors: string[] }
  | { type: 'max_turns'; maxTurns: number };

export function formatCause(kind: 'result' | 'verdict', cause: FormatCause): string {
  const path = `.orch/out/${kind}.json`;
  switch (cause.type) {
    case 'invalid': {
      const details = cause.errors.length > 0 ? cause.errors.slice(0, 3).join('; ') : '(no details)';
      return `Your ${kind} file was invalid: ${details}`;
    }
    case 'missing':
      return `You did not write ${path}. Write it as your last step, exactly as the output contract says.`;
    case 'max_turns':
      return `You ran out of turns (limit ${cause.maxTurns}). Do less per step and write ${path} before the limit.`;
  }
}
