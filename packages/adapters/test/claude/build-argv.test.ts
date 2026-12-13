import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RunRequest } from '@orch/core/ports';
import { buildArgv } from '../../src/claude/build-argv';

interface Golden { name: string; request: RunRequest; expected_argv: string[] }
const golden = JSON.parse(readFileSync(new URL('../../fixtures/claude/argv.golden.json', import.meta.url), 'utf8')) as Golden[];
const base = golden[0]!.request;

describe('buildArgv', () => {
  it('has the three golden cases', () => {
    expect(golden.map((g) => g.name)).toEqual(['builder', 'qa', 'planner_dash_prompt_empty_system']);
  });
  for (const g of golden) {
    it(`golden: ${g.name}`, () => {
      expect(buildArgv(g.request)).toEqual(g.expected_argv);
    });
  }
  it('omits --append-system-prompt for an empty system and --settings for an empty settingsPath', () => {
    const argv = buildArgv({ ...base, system: '', policy: { allowedTools: [], disallowedTools: [], settingsPath: '' } });
    expect(argv).toEqual(['-p', base.prompt, '--model', 'haiku', '--output-format', 'stream-json', '--verbose', '--permission-mode', 'dontAsk', '--permission-prompts', 'none',
      '--setting-sources', 'user', '--disable-slash-commands', '--strict-mcp-config', '--max-turns', '60']);
  });
  it('puts every tool pattern in its own argv element and the prompt right after -p', () => {
    const argv = buildArgv({ ...base, policy: { allowedTools: ['Read', 'Bash(pnpm test*)'], disallowedTools: ['Edit'], settingsPath: '/s.json' } });
    expect(argv.slice(0, 2)).toEqual(['-p', base.prompt]);
    expect(argv.slice(argv.indexOf('--allowedTools'))).toEqual(['--allowedTools', 'Read', 'Bash(pnpm test*)', '--disallowedTools', 'Edit']);
  });
  it('prepends a newline to a prompt that starts with a dash and never adds forbidden flags', () => {
    const argv = buildArgv({ ...base, prompt: '--help me' });
    expect(argv[1]).toBe('\n--help me');
    for (const f of ['--dangerously-skip-permissions', '--bare', '--plugin-dir', '--mcp-config', '--add-dir', '--resume']) expect(argv).not.toContain(f);
  });
});
