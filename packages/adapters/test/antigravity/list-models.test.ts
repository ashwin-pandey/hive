import { describe, expect, it } from 'vitest';
import { parseAgyModels } from '../../src/antigravity/list-models';

describe('parseAgyModels', () => {
  it('reads id and label from tab-separated lines and skips the header', () => {
    const text = 'Fetching available models...\ngemini-4-neon-high\tGemini 4 Neon (High)\ngemini-4-carbon-low\tGemini 4 Carbon (Low)\n';
    expect(parseAgyModels(text)).toEqual([
      { id: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' },
      { id: 'gemini-4-carbon-low', label: 'Gemini 4 Carbon (Low)' },
    ]);
  });
  it('ignores blank, untabbed and duplicate lines, and falls back to the id when the label is empty', () => {
    expect(parseAgyModels('\nnoise line\nm1\t\nm1\tagain\n')).toEqual([{ id: 'm1', label: 'm1' }]);
  });
});
