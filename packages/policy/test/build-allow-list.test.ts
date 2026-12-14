import { describe, expect, it } from 'vitest';
import { QA_TEST_GLOBS } from '@orch/core/ports';
import type { ExitContract } from '@orch/core/types';
import { buildAllowList } from '../src/build-allow-list';
import { PolicyError } from '../src/policy-error';

const RUN = 'r-4kx9m2';
const GIT_READ = ['Bash(git status)', 'Bash(git diff)', 'Bash(git diff --stat)', 'Bash(git diff --name-only)'];

function contract(allow: string[]): ExitContract {
  return { scope: { allow, deny: [] }, protected: [], creates: [], allow_empty: false, checks: [] };
}

function errorOf(fn: () => unknown): PolicyError | null {
  try {
    fn();
    return null;
  } catch (e) {
    return e instanceof PolicyError ? e : new PolicyError('invalid_role', 'not a PolicyError');
  }
}

describe('buildAllowList', () => {
  it('builder: reads, scope edits in order, output dir, git reads, merge command (no check commands)', () => {
    expect(buildAllowList(contract(['src/api/**', 'test/api/**']), 'builder', RUN)).toEqual([
      'Read(./**)',
      'Edit(src/api/**)',
      'Edit(test/api/**)',
      'Edit(.orch/out/**)',
      ...GIT_READ,
      'Bash(git merge orch/r-4kx9m2/run)',
    ]);
  });

  it('builder: brace globs are expanded in order', () => {
    expect(buildAllowList(contract(['{src,lib}/**/*.ts', 'docs/*.{md,txt}']), 'builder', RUN).slice(1, 5)).toEqual([
      'Edit(src/**/*.ts)', 'Edit(lib/**/*.ts)', 'Edit(docs/*.md)', 'Edit(docs/*.txt)',
    ]);
  });

  it('builder: slashless globs are allowed as written and duplicates are kept', () => {
    expect(buildAllowList(contract(['*.md', 'src/**', 'src/**']), 'builder', RUN).slice(1, 5)).toEqual([
      'Edit(*.md)', 'Edit(src/**)', 'Edit(src/**)', 'Edit(.orch/out/**)',
    ]);
  });

  it('qa: reads, one Edit per QA_TEST_GLOBS entry, output dir, git reads, no merge command', () => {
    const got = buildAllowList(contract(['src/api/**']), 'qa', RUN);
    expect(got).toEqual([
      'Read(./**)',
      ...QA_TEST_GLOBS.map((g) => `Edit(${g})`),
      'Edit(.orch/out/**)',
      ...GIT_READ,
    ]);
    expect(got).toContain('Edit(test/**)');
    expect(got).toContain('Edit(**/*.spec.*)');
    expect(got).not.toContain('Edit(src/api/**)');
  });

  it('planner: only the read rule, with a null contract', () => {
    expect(buildAllowList(null, 'planner', RUN)).toEqual(['Read(./**)']);
  });

  it('builder: throws unsafe_glob for a .. segment, with the glob as detail', () => {
    const e = errorOf(() => buildAllowList(contract(['../outside/**']), 'builder', RUN));
    expect(e?.code).toBe('unsafe_glob');
    expect(e?.detail).toBe('../outside/**');
  });

  it('builder: throws unsupported_glob for an extglob and for bad braces', () => {
    expect(errorOf(() => buildAllowList(contract(['src/@(a|b)']), 'builder', RUN))?.code).toBe('unsupported_glob');
    expect(errorOf(() => buildAllowList(contract(['src/{a}']), 'builder', RUN))?.code).toBe('unsupported_glob');
  });

  it.each(['**', '.claude/**', '.git/**', '.orch/**', '**/*.json', '{src,.claude}/**', '.git/config', '.orch/probe'])(
    'builder: throws reserved_glob for %s',
    (g) => {
      const e = errorOf(() => buildAllowList(contract([g]), 'builder', RUN));
      expect(e?.code).toBe('reserved_glob');
      expect(e?.detail).toBe(g);
    },
  );

  it('builder: does not reject globs that only look close to a reserved path', () => {
    expect(buildAllowList(contract(['.orch/out/**', '.github/**', 'src/.claude/**']), 'builder', RUN).slice(1, 4)).toEqual([
      'Edit(.orch/out/**)', 'Edit(.github/**)', 'Edit(src/.claude/**)',
    ]);
  });

  it('builder with a null contract throws invalid_id', () => {
    expect(errorOf(() => buildAllowList(null, 'builder', RUN))?.code).toBe('invalid_id');
  });

  it('standard adds the project test, lint and build scripts and lockfile installs for builder and qa, and nothing for the planner', () => {
    const c = contract(['src/**']);
    const strict = buildAllowList(c, 'builder', RUN, 'strict');
    const standard = buildAllowList(c, 'builder', RUN, 'standard');
    expect(strict).not.toContain('Bash(npm ci)');
    for (const rule of ['Bash(npm ci)', 'Bash(pnpm test*)', 'Bash(npm run build*)', 'Bash(pnpm install --frozen-lockfile)', 'Bash(go test*)']) expect(standard).toContain(rule);
    expect(standard.slice(0, strict.length - 1)).toEqual(strict.slice(0, strict.length - 1));
    expect(buildAllowList(c, 'qa', RUN, 'standard')).toContain('Bash(npm ci)');
    expect(buildAllowList(null, 'planner', RUN, 'standard')).toEqual(buildAllowList(null, 'planner', RUN, 'strict'));
  });
  it('standard never allows a plain install, a push or a shell', () => {
    const standard = buildAllowList(contract(['src/**']), 'builder', RUN, 'standard').join('\n');
    expect(standard).not.toMatch(/Bash\((npm install|pnpm install\*|pnpm add|yarn add|git push|sh|bash|zsh)/);
  });
});
