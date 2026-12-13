import { describe, it, expect } from 'vitest';
import { taskView } from '../../src/views/task-view';
import { fixtureBody, rowFromApi } from '../helpers/fixtures';

const items = fixtureBody('running', 'listTasks').items;

function toRow(api: any): any {
  const { contract, deps, ...rest } = api;
  return { ...rowFromApi(rest, ['wait_until', 'created_at', 'updated_at']), contract_json: JSON.stringify(contract), guidance: 'secret hint' };
}

describe('taskView', () => {
  it('reproduces each task of the listTasks fixture (contract parsed, deps given)', () => {
    for (const api of items) expect(taskView(toRow(api), api.deps)).toEqual(api);
  });
  it('hides contract_json and guidance', () => {
    const v = taskView(toRow(items[0]), []);
    expect('contract_json' in v).toBe(false);
    expect('guidance' in v).toBe(false);
  });
  it('converts wait_until to ISO when set', () => {
    const v = taskView({ ...toRow(items[1]), wait_until: 1797153330000, wait_reason: 'limit' }, []);
    expect(v.wait_until).toBe('2026-12-13T09:15:30.000Z');
    expect(v.wait_reason).toBe('limit');
  });
});
