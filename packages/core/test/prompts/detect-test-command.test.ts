import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { detectTestCommand } from '../../src/prompts/detect-test-command';

const ERR =
  'No test command found. Looked for: package.json scripts.test, Python tests with a pytest marker, go.mod with *_test.go files, a Makefile. Set the repository test command (repo_policy.test_argv) or the fast_test setting and start the run again.';

interface Case { name: string; files: string[]; packageJson: object | null; expect: { ok: boolean; argv?: string[] } }
const cases: Case[] = JSON.parse(
  readFileSync(new URL('../../../engine/prompts/examples/detect-test-command.cases.json', import.meta.url), 'utf8'),
);

describe('detectTestCommand: the 17 spec cases', () => {
  it('loads 17 cases', () => {
    expect(cases.length).toBe(17);
  });
  for (const c of cases) {
    it(c.name, () => {
      const r = detectTestCommand(c.files, c.packageJson);
      if (c.expect.ok) expect(r).toMatchObject({ ok: true, argv: c.expect.argv });
      else expect(r).toEqual({ ok: false, error: ERR });
    });
  }
});

describe('detectTestCommand: sources and edges', () => {
  it('reports the source of each rule', () => {
    expect(detectTestCommand(['package.json'], { scripts: { test: 'jest' } })).toEqual({ ok: true, argv: ['npm', 'test'], source: 'package.json scripts.test' });
    expect(detectTestCommand(['pytest.ini', 'test_a.py'], null)).toEqual({ ok: true, argv: ['python', '-m', 'pytest', '-q'], source: 'pytest' });
    expect(detectTestCommand(['go.mod', 'a_test.go'], null)).toEqual({ ok: true, argv: ['go', 'test', './...'], source: 'go' });
    expect(detectTestCommand(['GNUmakefile'], null)).toEqual({ ok: true, argv: ['make', 'test'], source: 'Makefile' });
  });

  it('ignores an empty test script and an unknown packageManager', () => {
    expect(detectTestCommand(['package.json'], { scripts: { test: '  ' } })).toEqual({ ok: false, error: ERR });
    expect(detectTestCommand(['package.json', 'yarn.lock'], { packageManager: 'bun@1', scripts: { test: 'x' } })).toMatchObject({ ok: true, argv: ['yarn', 'test'] });
  });

  it('only root-level markers count', () => {
    expect(detectTestCommand(['sub/go.mod', 'sub/a_test.go'], null)).toEqual({ ok: false, error: ERR });
  });
});
