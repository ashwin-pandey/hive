import type { ExitContract } from '@orch/core/types';

const SHORT_EXTENSION = /\.[A-Za-z][A-Za-z0-9]{0,4}$/;

/**
 * Rule S7: every argv element (index 1 or more) that looks like a repo path must name a file
 * that exists on the base branch, is created by an earlier task, or is created by this contract.
 */
export function pathArgProblems(
  contract: ExitContract,
  ctx: { baseFiles: ReadonlySet<string>; earlierCreates: ReadonlySet<string> },
): string[] {
  const problems: string[] = [];
  for (const check of contract.checks) {
    for (const element of check.argv.slice(1)) {
      if (element.startsWith('-') || element.includes('=') || element.includes('://') || element.startsWith('/')) continue;
      if (!element.includes('/') && !SHORT_EXTENSION.test(element)) continue;
      const p = element.startsWith('./') ? element.slice(2) : element;
      if (ctx.baseFiles.has(p) || ctx.earlierCreates.has(p) || contract.creates.includes(p)) continue;
      problems.push(`S7 check ${check.id}: ${p} is not on the base branch and not created by an earlier task`);
    }
  }
  return problems;
}
