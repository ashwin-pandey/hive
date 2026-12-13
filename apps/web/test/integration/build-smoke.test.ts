// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';

const webRoot = resolve(process.cwd());
let out = '';
beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), 'orch-web-build-'));
  await build({ root: webRoot, configFile: join(webRoot, 'vite.config.ts'), logLevel: 'silent', build: { outDir: out, emptyOutDir: true } });
}, 120000);
afterAll(() => { rmSync(out, { recursive: true, force: true }); });

describe('console production build', () => {
  it('writes index.html that mounts #root and loads one hashed module script from /assets/', () => {
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    expect(html).toContain('<div id="root"></div>');
    expect(html).toMatch(/<script type="module"[^>]* src="\/assets\/[^"]+\.js"/);
    expect(html).toContain('<title>SolarSquare Orchestrator</title>');
    expect(html).not.toContain('/src/main.tsx');
  });

  it('every /assets file that index.html references exists in the output', () => {
    const html = readFileSync(join(out, 'index.html'), 'utf8');
    const refs = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]!);
    expect(refs.length).toBeGreaterThanOrEqual(2);
    for (const r of refs) expect(existsSync(join(out, r))).toBe(true);
  });

  it('emits a JavaScript bundle with its source map and a CSS file', () => {
    const files = readdirSync(join(out, 'assets'));
    expect(files.some((f) => f.endsWith('.js'))).toBe(true);
    expect(files.some((f) => f.endsWith('.js.map'))).toBe(true);
    expect(files.some((f) => f.endsWith('.css'))).toBe(true);
  });

  it('copies public files: the logo is in the output root', () => {
    expect(existsSync(join(out, 'solarsquare-logo.svg'))).toBe(true);
  });

  it('the bundle contains no dev-server or test-only code', () => {
    const js = readdirSync(join(out, 'assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(out, 'assets', f), 'utf8')).join('\n');
    expect(js).not.toContain('@testing-library');
    expect(js).not.toContain('vitest');
    expect(js.length).toBeGreaterThan(50000);
  });
});
