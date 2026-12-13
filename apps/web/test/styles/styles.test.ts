import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (name: string): string =>
  readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../src/styles', name), 'utf8').replace(/\s+/g, ' ');

describe('tokens.css', () => {
  const css = read('tokens.css');
  const tokens: Array<[string, string]> = [
    ['--ink', '#0E0D0B'], ['--paper', '#FBFAF7'], ['--surface', '#FFFFFF'], ['--border', '#ECEAE2'],
    ['--blue', '#2A66F2'], ['--sun', '#FFC11F'], ['--rust', '#D9522B'], ['--leaf', '#2BA84A'], ['--muted', '#6B6A64'],
    ['--radius-card', '14px'], ['--radius-control', '8px'],
  ];
  it('declares :root', () => {
    expect(css).toMatch(/:root\s*\{/);
  });
  for (const [name, value] of tokens) {
    it(`defines ${name}`, () => {
      const re = new RegExp(`${name}:\\s*${value.replace('#', '#')}\\s*;`, 'i');
      expect(css).toMatch(re);
    });
  }
  it('defines the two font stacks', () => {
    expect(css).toMatch(/--font-sans:\s*'Noto Sans', system-ui, sans-serif;/);
    expect(css).toMatch(/--font-mono:\s*'Geist Mono', ui-monospace, monospace;/);
  });
  it('defines the spacing scale', () => {
    for (const [n, px] of [[1, 4], [2, 8], [3, 12], [4, 16], [5, 24], [6, 32]] as const) {
      expect(css).toMatch(new RegExp(`--space-${n}:\\s*${px}px;`));
    }
  });
});

describe('base.css', () => {
  const css = read('base.css');
  it('sets body typography', () => {
    expect(css).toMatch(/body\s*\{[^}]*font-family:\s*var\(--font-sans\)/);
    expect(css).toMatch(/body\s*\{[^}]*font-size:\s*14px/);
    expect(css).toMatch(/body\s*\{[^}]*line-height:\s*1\.5/);
    expect(css).toMatch(/body\s*\{[^}]*background:\s*var\(--paper\)/);
    expect(css).toMatch(/body\s*\{[^}]*color:\s*var\(--ink\)/);
  });
  it('has the focus ring', () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--blue\)/);
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline-offset:\s*2px/);
  });
  it('defines the card', () => {
    expect(css).toMatch(/\.card\s*\{[^}]*background:\s*var\(--surface\)/);
    expect(css).toMatch(/\.card\s*\{[^}]*border:\s*1px solid var\(--border\)/);
    expect(css).toMatch(/\.card\s*\{[^}]*border-radius:\s*var\(--radius-card\)/);
    expect(css).toMatch(/\.card\s*\{[^}]*padding:\s*16px/);
  });
  it('defines the three button kinds, height 36', () => {
    expect(css).toMatch(/\.btn\s*\{[^}]*height:\s*36px/);
    expect(css).toMatch(/\.btn\s*\{[^}]*border-radius:\s*var\(--radius-control\)/);
    expect(css).toMatch(/\.btn-primary\s*\{[^}]*background:\s*var\(--ink\)/);
    expect(css).toMatch(/\.btn-primary\s*\{[^}]*color:\s*var\(--paper\)/);
    expect(css).toMatch(/\.btn-secondary\s*\{[^}]*background:\s*var\(--surface\)/);
    expect(css).toMatch(/\.btn-destructive\s*\{[^}]*color:\s*var\(--rust\)/);
    expect(css).toMatch(/\.btn-destructive\s*\{[^}]*border-color:\s*var\(--rust\)/);
  });
  it('dims disabled buttons', () => {
    expect(css).toMatch(/\.btn:disabled\s*\{[^}]*opacity:\s*0\.4/);
    expect(css).toMatch(/\.btn:disabled\s*\{[^}]*cursor:\s*not-allowed/);
  });
  it('defines the badge with a 14% tint and ink text', () => {
    expect(css).toMatch(/\.badge\s*\{[^}]*display:\s*inline-flex/);
    expect(css).toMatch(/\.badge\s*\{[^}]*color:\s*var\(--ink\)/);
    expect(css).toMatch(/color-mix\(in srgb, var\(--tone\) 14%, white\)/);
    expect(css).toMatch(/\.badge-dot\s*\{[^}]*width:\s*8px/);
    for (const t of ['blue', 'sun', 'rust', 'leaf', 'muted']) {
      expect(css).toMatch(new RegExp(`\\[data-tone=['"]?${t}['"]?\\]\\s*\\{[^}]*--tone:\\s*var\\(--${t}\\)`));
    }
  });
  it('defines helper classes', () => {
    for (const c of ['.mono', '.muted', '.sr-only', '.stack', '.cluster', '.input', '.field', '.banner', '.table', '.bar', '.bar-fill', '.pre', '.chip', '.tabs', '.tab']) {
      expect(css).toContain(c);
    }
  });
});
