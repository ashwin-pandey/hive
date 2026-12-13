import { describe, expect, it } from 'vitest';
import { placeholdersOf } from '../../src/prompts/placeholders-of';

describe('placeholdersOf', () => {
  it('returns distinct names in order of first appearance', () => {
    expect(placeholdersOf('{{b}} x {{a}} y {{b}} {{a1_z}}')).toEqual(['b', 'a', 'a1_z']);
  });

  it('returns an empty list when there is no placeholder', () => {
    expect(placeholdersOf('plain text')).toEqual([]);
    expect(placeholdersOf('')).toEqual([]);
  });

  it('ignores text that is not a valid placeholder', () => {
    expect(placeholdersOf('{{ a }} {{A}} {{1a}} {a} {{a-b}} {{ok}}')).toEqual(['ok']);
  });
});
