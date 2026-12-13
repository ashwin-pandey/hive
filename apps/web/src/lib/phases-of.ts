import type { Task } from '../api/types';
import { phaseSlug } from './format';

export interface PhaseTab { slug: string; label: string; count: number }

/** Builds the phase tabs for a task list, ordered by first appearance (smallest task `n` first). */
export function phasesOf(tasks: Task[]): PhaseTab[] {
  const sorted = [...tasks].sort((a, b) => a.n - b.n);
  const tabs: PhaseTab[] = [];
  const bySlug = new Map<string, PhaseTab>();
  for (const task of sorted) {
    const slug = phaseSlug(task.phase);
    const existing = bySlug.get(slug);
    if (existing) {
      existing.count += 1;
      continue;
    }
    const label = slug === 'other' && task.phase === '' ? 'Other' : task.phase;
    const tab: PhaseTab = { slug, label, count: 1 };
    bySlug.set(slug, tab);
    tabs.push(tab);
  }
  return tabs;
}
