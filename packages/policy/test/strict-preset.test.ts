import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STRICT_PRESET } from '../src/strict-preset';

const json: unknown = JSON.parse(readFileSync(new URL('../preset-strict.json', import.meta.url), 'utf8'));

describe('STRICT_PRESET', () => {
  it('equals preset-strict.json exactly (every key, every value, every order)', () => {
    expect(STRICT_PRESET).toEqual(json);
  });

  it('keeps the key facts the generator relies on', () => {
    expect(STRICT_PRESET.name).toBe('strict');
    expect(STRICT_PRESET.cli.fixed_flags).toEqual([
      '--permission-mode', 'dontAsk', '--permission-prompts', 'none', '--setting-sources', 'user', '--disable-slash-commands', '--strict-mcp-config',
    ]);
    expect(STRICT_PRESET.read_allow).toEqual(['Read(./**)']);
    expect(STRICT_PRESET.output_allow).toEqual(['Edit(.orch/out/**)']);
    expect(STRICT_PRESET.builder_merge_allow).toBe('Bash(git merge orch/{runId}/run)');
    expect(STRICT_PRESET.max_pattern_length).toBe(300);
    expect(STRICT_PRESET.max_brace_expansions).toBe(32);
    expect(STRICT_PRESET.max_brace_groups).toBe(3);
    expect(STRICT_PRESET.static_deny_paths).toHaveLength(7);
    expect(STRICT_PRESET.static_deny_bash).toHaveLength(35);
    expect(STRICT_PRESET.never_allow_argv0).toHaveLength(31);
  });
});
