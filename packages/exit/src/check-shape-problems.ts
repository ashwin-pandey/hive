import type { ExitContract } from '@orch/core/types';

/**
 * Contract shape rules S5 and S6.
 * S5: a check id that repeats an earlier id is reported once per repeat.
 * S6: a `stdout_regex` that does not compile as a JavaScript RegExp (flag 'm') is reported.
 * Returns all S5 problems first, then all S6 problems. Pure.
 */
export function checkShapeProblems(contract: ExitContract): string[] {
  const problems: string[] = [];

  const seen = new Set<string>();
  for (const check of contract.checks) {
    if (seen.has(check.id)) {
      problems.push(`S5 check ${check.id}: duplicate check id`);
    }
    seen.add(check.id);
  }

  for (const check of contract.checks) {
    const source = check.expect.stdout_regex;
    if (source === undefined) continue;
    try {
      new RegExp(source, 'm');
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      problems.push(`S6 check ${check.id}: stdout_regex does not compile: ${message}`);
    }
  }

  return problems;
}
