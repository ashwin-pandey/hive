import { describe, expect, it } from 'vitest';
import { runTitle, titleOfRun } from '../../src/lib/run-title';

describe('runTitle', () => {
  it('keeps a short goal as it is, without the final full stop', () => {
    expect(runTitle('Add pagination to the tickets endpoint')).toBe('Add pagination to the tickets endpoint');
    expect(runTitle('Fix the login bug.')).toBe('Fix the login bug');
  });
  it('takes the first sentence of a long goal', () => {
    expect(runTitle('I would like to build an html game. Please research a genre and give me a complete game.')).toBe('I would like to build an html game');
  });
  it('uses the first non-empty line and clips a very long one at a word', () => {
    expect(runTitle('\n\n  Build it\nsecond line')).toBe('Build it');
    const t = runTitle('word '.repeat(60));
    expect(t.length).toBeLessThanOrEqual(72);
    expect(t.endsWith('…')).toBe(true);
  });
  it('has a placeholder for an empty goal', () => {
    expect(runTitle('   ')).toBe('Untitled run');
  });
});

describe('titleOfRun', () => {
  it('prefers the planner title and falls back to the goal', () => {
    expect(titleOfRun({ title: ' Add audio and a Top 5 panel ', goal: 'x' })).toBe('Add audio and a Top 5 panel');
    expect(titleOfRun({ title: null, goal: 'Fix the login bug. More text.' })).toBe('Fix the login bug');
    expect(titleOfRun({ goal: 'Fix it please now.' })).toBe('Fix it please now');
  });
});
