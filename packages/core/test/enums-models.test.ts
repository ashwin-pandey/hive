import { describe, expect, it } from 'vitest';
import { CLAUDE_MODELS, MODEL_ID_PATTERN, Provider, isModelForProvider } from '../src/enums';

describe('providers and models', () => {
  it('lists every provider', () => {
    expect([...Provider]).toEqual(['claude_code', 'antigravity', 'codex', 'fake']);
  });
  it('Claude and the fake provider take only the Claude aliases', () => {
    for (const m of CLAUDE_MODELS) {
      expect(isModelForProvider('claude_code', m)).toBe(true);
      expect(isModelForProvider('fake', m)).toBe(true);
    }
    expect(isModelForProvider('claude_code', 'gpt-5-codex')).toBe(false);
    expect(isModelForProvider('fake', 'gemini-4-carbon-high')).toBe(false);
  });
  it('Antigravity and Codex take model ids', () => {
    expect(isModelForProvider('antigravity', 'gemini-4-carbon-high')).toBe(true);
    expect(isModelForProvider('antigravity', 'claude-sonnet-5-5-low')).toBe(true);
    expect(isModelForProvider('codex', 'gpt-5-codex')).toBe(true);
    expect(isModelForProvider('codex', 'qwen3-coder:30b')).toBe(true);
  });
  it('rejects ids with spaces, leading dashes, shell characters or more than 80 characters', () => {
    for (const bad of ['', 'a b', '-x', 'a;b', '$(x)', 'a'.repeat(81)]) {
      expect(MODEL_ID_PATTERN.test(bad)).toBe(false);
      expect(isModelForProvider('codex', bad)).toBe(false);
    }
  });
});
