import { describe, expect, it } from 'vitest';
import { describeBuilders, describeCommands, isSmallModel } from '../../src/prompt-vars/describe-builders';
import { allowedBashCommands } from '@orch/policy/strict-preset';

const acct = (id: string, label: string, state = 'connected') => ({ id, label, state }) as never;
const prof = (id: string, account_id: string, model: string, roles: string[], state = 'active', max_parallel = 1) => ({ id, account_id, model, roles, state, max_parallel }) as never;

describe('describeBuilders', () => {
  it('lists active builder profiles on connected accounts and marks small models', () => {
    const text = describeBuilders(
      [prof('p1', 'a1', 'haiku', ['builder'], 'active', 2), prof('p2', 'a2', 'sonnet', ['builder', 'qa']), prof('p3', 'a1', 'sonnet', ['qa']), prof('p4', 'a1', 'haiku', ['builder'], 'disabled'), prof('p5', 'a3', 'sonnet', ['builder'])],
      [acct('a1', 'Personal'), acct('a2', 'Work'), acct('a3', 'Off', 'disconnected')],
    );
    expect(text).toBe('- haiku on Personal, up to 2 at a time: a SMALL model: needs tiny, explicit tasks\n- sonnet on Work, up to 1 at a time: a capable model');
  });
  it('says none configured when there is no builder', () => {
    expect(describeBuilders([], [])).toBe('(none configured)');
  });
  it('treats haiku, mini, flash and low as small', () => {
    expect(['haiku', 'gpt-5-mini', 'gemini-flash', 'gemini-4-neon-low'].every(isSmallModel)).toBe(true);
    expect(['sonnet', 'gemini-4-neon-high'].some(isSmallModel)).toBe(false);
  });
  it('formats commands as a dash list', () => {
    expect(describeCommands(['git status', 'make test*'])).toBe('- git status\n- make test*');
    expect(describeCommands([])).toBe('(none)');
  });
});

describe('allowedBashCommands', () => {
  it('strict is the git reads only; standard adds the enabled groups and custom rules', () => {
    expect(allowedBashCommands('strict')).toEqual(['git status', 'git diff', 'git diff --stat', 'git diff --name-only']);
    const std = allowedBashCommands('standard', { disabled_groups: ['make'], custom: ['Bash(npm run e2e*)'] });
    expect(std).toContain('node --test*');
    expect(std).toContain('npm run e2e*');
    expect(std).not.toContain('make test*');
  });
});
