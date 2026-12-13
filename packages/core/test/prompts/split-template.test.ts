import { describe, expect, it } from 'vitest';
import { splitTemplate } from '../../src/prompts/split-template';

describe('splitTemplate', () => {
  it('drops the documentation, splits the parts and trims newlines', () => {
    const text = 'doc line\n\n<!-- SYSTEM -->\n\nsys one\nsys two\n\n<!-- USER -->\nuser one\n\n\n';
    expect(splitTemplate(text)).toEqual({ system: 'sys one\nsys two', user: 'user one' });
  });

  it('keeps placeholders untouched', () => {
    const text = 'x\n<!-- SYSTEM -->\n{{a}}\n<!-- USER -->\n{{b}} and {{c}}\n';
    expect(splitTemplate(text)).toEqual({ system: '{{a}}', user: '{{b}} and {{c}}' });
  });

  it('throws when a marker is missing', () => {
    const msg = 'template needs exactly one SYSTEM marker line and one USER marker line';
    expect(() => splitTemplate('a\n<!-- SYSTEM -->\nb\n')).toThrow(msg);
    expect(() => splitTemplate('a\n<!-- USER -->\nb\n')).toThrow(msg);
  });

  it('throws when a marker appears twice', () => {
    const msg = 'template needs exactly one SYSTEM marker line and one USER marker line';
    const text = 'a\n<!-- SYSTEM -->\nb\n<!-- SYSTEM -->\nc\n<!-- USER -->\nd\n';
    expect(() => splitTemplate(text)).toThrow(msg);
  });

  it('throws when USER comes before SYSTEM', () => {
    const text = 'a\n<!-- USER -->\nb\n<!-- SYSTEM -->\nc\n';
    expect(() => splitTemplate(text)).toThrow('SYSTEM marker must come before USER marker');
  });
});
