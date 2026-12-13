import { STRICT_PRESET } from './strict-preset';
import { bashPatternMatches } from './bash-pattern-matches';

// Turns one contract check argv into an exact Bash(...) allow rule.
// Returns null when the check is unsafe to allow; the orchestrator still runs it either way.
export function buildCheckPattern(argv: readonly string[], deny: readonly string[]): string | null {
  if (argv.length === 0) return null;

  const safe = new RegExp(STRICT_PRESET.safe_arg_pattern);
  if (!argv.every((x) => safe.test(x))) return null;

  const first = argv[0];
  if (first === undefined) return null;
  const base = first.split('/').pop() ?? first;
  if (STRICT_PRESET.never_allow_argv0.includes(base)) return null;

  const command = argv.join(' ');
  const pattern = `Bash(${command})`;
  if (pattern.length > STRICT_PRESET.max_pattern_length) return null;

  if (deny.some((d) => d.startsWith('Bash(') && bashPatternMatches(d, command))) return null;

  return pattern;
}
