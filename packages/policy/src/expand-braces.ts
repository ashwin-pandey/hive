import { PolicyError } from './policy-error';
import { STRICT_PRESET } from './strict-preset';

const FLAT_GROUP = /\{[^{}]*\}/g;

/**
 * Expands flat `{a,b}` brace groups of a glob into a list of plain globs.
 * The first group changes slowest in the result order. Pure; returns a new array.
 * Throws PolicyError('unsupported_glob') on nested/unbalanced braces, too many
 * groups or results, single-alternative or empty alternatives, or `..` in an alternative.
 */
export function expandBraces(glob: string): string[] {
  const fail = (): never => {
    throw new PolicyError('unsupported_glob', glob);
  };

  const groups = glob.match(FLAT_GROUP) ?? [];
  if (/[{}]/.test(glob.replace(FLAT_GROUP, ''))) fail();
  if (groups.length > STRICT_PRESET.max_brace_groups) fail();

  let out: string[] = [glob];
  for (const group of groups) {
    const alts = group.slice(1, -1).split(',');
    if (alts.length < 2 || alts.some((a) => a === '' || a.includes('..'))) fail();
    out = out.flatMap((s) => alts.map((a) => s.replace(group, () => a)));
    if (out.length > STRICT_PRESET.max_brace_expansions) fail();
  }
  return out;
}
