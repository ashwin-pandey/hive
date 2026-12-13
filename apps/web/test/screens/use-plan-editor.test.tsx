// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { usePlanEditor } from '../../src/state/use-plan-editor';
import { fixtureBody } from '../helpers/fixtures';
import type { PlanDetail } from '../../src/api/types';

afterEach(() => cleanup());
const detail: PlanDetail = fixtureBody('plan-review', 'getPlan');
const pretty = JSON.stringify(detail.plan.body, null, 2);

describe('usePlanEditor', () => {
  it('starts with the pretty-printed body, clean and not saveable', () => {
    const { result } = renderHook(() => usePlanEditor(detail));
    expect(result.current.text).toBe(pretty);
    expect(result.current.dirty).toBe(false);
    expect(result.current.canSave).toBe(false);
    expect(result.current.parsed).toEqual(detail.plan.body);
  });
  it('a valid change is dirty and saveable, with the parsed body', () => {
    const { result } = renderHook(() => usePlanEditor(detail));
    const edited = { tasks: [{ ...detail.plan.body.tasks[0]!, title: 'Renamed' }, detail.plan.body.tasks[1]!] };
    act(() => result.current.setText(JSON.stringify(edited, null, 2)));
    expect(result.current.dirty).toBe(true);
    expect(result.current.canSave).toBe(true);
    expect(result.current.parsed?.tasks[0]?.title).toBe('Renamed');
  });
  it('invalid JSON is dirty, not saveable, with parsed null', () => {
    const { result } = renderHook(() => usePlanEditor(detail));
    act(() => result.current.setText('{"tasks": ['));
    expect(result.current.dirty).toBe(true);
    expect(result.current.canSave).toBe(false);
    expect(result.current.parsed).toBeNull();
  });
  it('reformatting without changing content is not dirty', () => {
    const { result } = renderHook(() => usePlanEditor(detail));
    act(() => result.current.setText(JSON.stringify(detail.plan.body)));
    expect(result.current.dirty).toBe(false);
    expect(result.current.canSave).toBe(false);
  });
  it('reset restores the loaded body', () => {
    const { result } = renderHook(() => usePlanEditor(detail));
    act(() => result.current.setText('x'));
    act(() => result.current.reset());
    expect(result.current.text).toBe(pretty);
    expect(result.current.dirty).toBe(false);
  });
  it('a newly loaded plan version replaces the text and clears the edit', () => {
    const { result, rerender } = renderHook(({ d }) => usePlanEditor(d), { initialProps: { d: detail as PlanDetail | undefined } });
    act(() => result.current.setText('x'));
    const next: PlanDetail = { ...detail, etag: '"new"', plan: { ...detail.plan, id: 'r-4kx9m2.v3', version: 3, body: { tasks: [] } } };
    rerender({ d: next });
    expect(result.current.text).toBe(JSON.stringify({ tasks: [] }, null, 2));
    expect(result.current.dirty).toBe(false);
  });
  it('without a plan the text is empty and nothing is saveable', () => {
    const { result } = renderHook(() => usePlanEditor(undefined));
    expect(result.current.text).toBe('');
    expect(result.current.canSave).toBe(false);
    expect(result.current.dirty).toBe(false);
  });
});
