import { useEffect, useState } from 'react';
import type { PlanBody, PlanDetail } from '../api/types';

export interface PlanEditorState {
  text: string;
  setText: (text: string) => void;
  parsed: PlanBody | null;
  dirty: boolean;
  canSave: boolean;
  reset: () => void;
}

function isPlanBody(value: unknown): value is PlanBody {
  if (typeof value !== 'object' || value === null) return false;
  return Array.isArray((value as { tasks?: unknown }).tasks);
}

export function usePlanEditor(detail: PlanDetail | undefined): PlanEditorState {
  const base = detail ? JSON.stringify(detail.plan.body, null, 2) : '';
  const planId = detail?.plan.id;
  const etag = detail?.etag;

  const [text, setText] = useState<string>(base);

  // A newly loaded plan version (new id or etag) replaces the text and drops the edit.
  useEffect(() => {
    setText(base);
    // `base` is derived from the same detail; the id/etag pair identifies when it changes.
  }, [planId, etag]);

  let parsed: PlanBody | null = null;
  if (text !== '') {
    try {
      const value: unknown = JSON.parse(text);
      parsed = isPlanBody(value) ? value : null;
    } catch {
      parsed = null;
    }
  }

  const dirty = detail === undefined
    ? false
    : parsed === null
      ? text !== base
      : JSON.stringify(parsed) !== JSON.stringify(detail.plan.body);

  const canSave = parsed !== null && dirty;

  const reset = (): void => setText(base);

  return { text, setText, parsed, dirty, canSave, reset };
}
