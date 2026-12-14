const SAFE_WORD = /^[A-Za-z0-9_@%+=,./:-]+$/;

/**
 * Turns the deny-list entries of the strict policy (Claude pattern syntax, for example
 * `Bash(git push*)`) into command prefixes. Only plain command words can be expressed:
 * entries with other wildcards or flags (such as `Bash(git -*)`) are skipped.
 */
export function denyPrefixes(disallowedTools: string[]): string[][] {
  const out: string[][] = [];
  const seen = new Set<string>();
  for (const entry of disallowedTools) {
    const m = /^Bash\(([\s\S]*)\)$/.exec(entry);
    if (m === null) continue;
    const words = (m[1] ?? '').replace(/\*$/, '').trim().split(/\s+/).filter((w) => w !== '');
    if (words.length === 0 || words.some((w) => !SAFE_WORD.test(w) || w.startsWith('-') || w.includes('*'))) continue;
    const key = words.join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(words);
  }
  return out;
}

/** The Starlark rules file: every denied prefix is forbidden. */
export function renderRules(prefixes: string[][]): string {
  const lines = ['# Written by Hive before each session. Do not edit: it is regenerated.'];
  for (const words of prefixes) {
    lines.push(`prefix_rule(pattern = [${words.map((w) => JSON.stringify(w)).join(', ')}], decision = "forbidden", justification = "Hive policy")`);
  }
  return lines.join('\n') + '\n';
}

/** Where the rules file goes inside the account folder (CODEX_HOME). The engine writes it before the session starts. */
export const RULES_FILE = 'rules/hive.rules';
