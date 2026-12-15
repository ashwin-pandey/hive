import { describe, expect, it } from 'vitest';
import { testFilesToWiden } from '../src/widen-scope-from-failure';

const contract = (allow: string[], prot: string[] = []) => ({ scope: { allow, deny: [] }, protected: prot, creates: [], allow_empty: false, checks: [] }) as never;
const tracked = ['src/render.js', 'src/game.js', 'tests/render-hud.test.js', 'tests/game.test.js', 'tests/render.test.js', 'tests/helpers/fakectx.js', 'Makefile'];
const output = `✖ restart resets score (1.2ms)
  AssertionError: best is still shown
      at TestContext.<anonymous> (file:///work/r-1/t1/tests/game.test.js:145:3)
      at src/game.js:10:2
test at tests/render.test.js:7:1`;

describe('testFilesToWiden', () => {
  it('adds tracked test files named in the failure that the task may not edit yet', () => {
    expect(testFilesToWiden(output, tracked, contract(['src/render.js', 'tests/render-hud.test.js'], ['Makefile']), [])).toEqual(['tests/game.test.js', 'tests/render.test.js']);
  });
  it('skips source files, protected tests, files already in scope and files another unfinished task owns', () => {
    const c = contract(['src/render.js', 'tests/game.test.js'], ['tests/render.test.js']);
    expect(testFilesToWiden(output, tracked, c, [])).toEqual([]);
    expect(testFilesToWiden(output, tracked, contract(['src/render.js']), ['tests/game.test.js'])).toEqual(['tests/render.test.js']);
  });
  it('ignores paths that are not tracked and caps the list at five', () => {
    expect(testFilesToWiden('tests/ghost.test.js:1', tracked, contract([]), [])).toEqual([]);
    const many = Array.from({ length: 9 }, (_, i) => `tests/t${i}.test.js`);
    expect(testFilesToWiden(many.join('\n'), many, contract([]), [])).toHaveLength(5);
  });
});
