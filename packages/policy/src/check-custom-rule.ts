import { STRICT_PRESET } from './strict-preset';

const SHELL_CHARS = /[;&|<>`$()\n\r\\{}]/;

/**
 * Why `rule` cannot be an allow rule of the person's own, or null when it can. A rule is `Bash(<command>)`, where the command may end
 * in `*`. It may not contain shell syntax, start with a shell or a never-allowed program, be broader than a deny rule, or reach
 * something a deny rule blocks.
 */
export function checkCustomRule(rule: string): string | null {
  const m = /^Bash\((.+)\)$/.exec(rule);
  if (m === null) return 'Write it as Bash(command), for example Bash(npm run e2e*).';
  const cmd = m[1]!.trim();
  if (rule.length > STRICT_PRESET.max_pattern_length) return `It is longer than ${STRICT_PRESET.max_pattern_length} characters.`;
  if (SHELL_CHARS.test(cmd)) return 'It may not contain ; & | < > ` $ ( ) { } or a backslash. Allow one plain command.';
  if (cmd.startsWith('*') || !/^[A-Za-z0-9_.@%+=,/:~ *-]+$/.test(cmd)) return 'Use only letters, digits, spaces and . _ - / : @ + = , ~ and a trailing *.';
  if (cmd.slice(0, -1).includes('*')) return 'A * may only be the last character.';
  const argv0 = cmd.split(' ')[0]!.replace(/\*$/, '');
  if (argv0 === '' || STRICT_PRESET.never_allow_argv0.includes(argv0)) return `${argv0 || 'That'} cannot be allowed: it can run anything.`;
  const head = cmd.endsWith('*') ? cmd.slice(0, -1) : cmd;
  for (const d of STRICT_PRESET.static_deny_bash) {
    const dh = d.slice(5, -1).replace(/\*$/, '').trimEnd();
    if (dh === '') continue;
    // The rule starts with a denied command, or is a shorter prefix of one (for example git* would cover git push).
    if (head.startsWith(dh) || (cmd.endsWith('*') && dh.startsWith(head.trimEnd()))) return `It overlaps ${d}, which Hive always blocks.`;
  }
  return null;
}

/** Why the settings are not acceptable, or null. Unknown group ids are an error. */
export function permissionSettingsProblem(s: { disabled_groups: string[]; custom: string[] }, groupIds: string[]): { field: string; message: string } | null {
  const bad = s.disabled_groups.find((g) => !groupIds.includes(g));
  if (bad !== undefined) return { field: 'disabled_groups', message: `Unknown group: ${bad}.` };
  if (s.custom.length > 50) return { field: 'custom', message: 'At most 50 custom commands.' };
  for (const r of s.custom) {
    const p = checkCustomRule(r);
    if (p !== null) return { field: 'custom', message: `${r}: ${p}` };
  }
  return null;
}
