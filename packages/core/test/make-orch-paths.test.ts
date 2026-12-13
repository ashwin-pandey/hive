import { describe, expect, it } from 'vitest';
import { makeOrchPaths } from '../src/make-orch-paths';

const HOME = '/Users/a/.orch';
const paths = makeOrchPaths(HOME);

describe('makeOrchPaths', () => {
  it('exposes the home directory', () => {
    expect(paths.home).toBe(HOME);
  });

  it('builds mirror and work directories', () => {
    expect(paths.mirrorDir('solarsquare/web-app')).toBe('/Users/a/.orch/mirrors/solarsquare__web-app.git');
    expect(paths.runWorkDir('r-4kx9m2')).toBe('/Users/a/.orch/work/r-4kx9m2');
    expect(paths.mergeWorktree('r-4kx9m2')).toBe('/Users/a/.orch/work/r-4kx9m2/merge');
    expect(paths.planWorktree('r-4kx9m2')).toBe('/Users/a/.orch/work/r-4kx9m2/plan');
    expect(paths.taskWorktree('r-4kx9m2.t3')).toBe('/Users/a/.orch/work/r-4kx9m2/r-4kx9m2.t3');
  });

  it('builds run directory files', () => {
    expect(paths.runDir('r-4kx9m2')).toBe('/Users/a/.orch/runs/r-4kx9m2');
    expect(paths.memoryFile('r-4kx9m2')).toBe('/Users/a/.orch/runs/r-4kx9m2/memory.md');
    expect(paths.journalFile('r-4kx9m2')).toBe('/Users/a/.orch/runs/r-4kx9m2/merge-journal.json');
    expect(paths.policyDir('r-4kx9m2')).toBe('/Users/a/.orch/runs/r-4kx9m2/policy');
    expect(paths.settingsFile('r-4kx9m2', 'r-4kx9m2.t3')).toBe('/Users/a/.orch/runs/r-4kx9m2/policy/r-4kx9m2.t3.settings.json');
    expect(paths.settingsFile('r-4kx9m2', 'plan')).toBe('/Users/a/.orch/runs/r-4kx9m2/policy/plan.settings.json');
    expect(paths.planDir('r-4kx9m2')).toBe('/Users/a/.orch/runs/r-4kx9m2/plan');
    expect(paths.resultFile('r-4kx9m2', 3, 2)).toBe('/Users/a/.orch/runs/r-4kx9m2/results/t3-a2.json');
  });

  it('builds log, account and service files', () => {
    expect(paths.logDir('r-4kx9m2')).toBe('/Users/a/.orch/logs/r-4kx9m2');
    expect(paths.sessionLog('r-4kx9m2', 's_k3m9q2xa')).toBe('/Users/a/.orch/logs/r-4kx9m2/s_k3m9q2xa.jsonl');
    expect(paths.sessionRaw('r-4kx9m2', 's_k3m9q2xa')).toBe('/Users/a/.orch/logs/r-4kx9m2/s_k3m9q2xa.raw.jsonl');
    expect(paths.accountConfigDir('a_4kx9m2')).toBe('/Users/a/.orch/accounts/a_4kx9m2/claude');
    expect(paths.orchestratorLog()).toBe('/Users/a/.orch/logs/orchestrator.log');
    expect(paths.lockFile()).toBe('/Users/a/.orch/service.lock');
    expect(paths.universalFile()).toBe('/Users/a/.orch/universal.md');
  });

  it('ignores a trailing slash on home', () => {
    const p = makeOrchPaths('/Users/a/.orch/');
    expect(p.home).toBe('/Users/a/.orch');
    expect(p.lockFile()).toBe('/Users/a/.orch/service.lock');
  });

  it('rejects an invalid repo name in mirrorDir', () => {
    expect(() => paths.mirrorDir('noslash')).toThrow('invalid repo: noslash');
    expect(() => paths.mirrorDir('a/../b')).toThrow('invalid repo');
    expect(() => paths.mirrorDir('../x')).toThrow('invalid repo: ../x');
    expect(() => paths.mirrorDir('a/b c')).toThrow('invalid repo: a/b c');
    expect(() => paths.mirrorDir('./x')).toThrow('invalid repo: ./x');
  });
});
