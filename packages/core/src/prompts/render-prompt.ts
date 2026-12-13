import type { PromptKind } from '../ports';
import type { PlaceholderRow } from './parse-placeholder-table';
import { normalizeValue } from './normalize-value';
import { placeholdersOf } from './placeholders-of';
import { splitTemplate } from './split-template';
import { truncateValue } from './truncate-value';

export interface PromptData {
  templates: Record<PromptKind, string>;       // raw template file text per kind
  table: Map<string, PlaceholderRow>;          // from parsePlaceholderTable
}

const KINDS: readonly PromptKind[] = ['planner', 'plan_review', 'plan_revise', 'builder', 'qa'];

/**
 * Fills the template of `kind` from `vars`. Core does no file access: the caller passes the
 * template texts and the placeholder table in `data`. Behavior: prompt-spec.md section 4.
 */
export function renderPrompt(
  kind: PromptKind,
  vars: Record<string, string>,
  data: PromptData,
): { system: string; user: string } {
  if (!KINDS.includes(kind) || !Object.prototype.hasOwnProperty.call(data.templates, kind)) {
    throw new Error('unknown prompt kind: ' + kind);
  }

  const { system, user } = splitTemplate(data.templates[kind]);
  const needed = placeholdersOf(system + '\n' + user);

  for (const name of needed) {
    if (!Object.prototype.hasOwnProperty.call(vars, name)) {
      throw new Error('missing variable: ' + name);
    }
  }
  const neededSet = new Set(needed);
  for (const key of Object.keys(vars)) {
    if (!neededSet.has(key)) {
      throw new Error('unexpected variable: ' + key);
    }
  }

  const values: Record<string, string> = {};
  for (const name of needed) {
    const row = data.table.get(name);
    if (row === undefined) {
      throw new Error('variable not in placeholder table: ' + name);
    }
    if (typeof vars[name] !== 'string') {
      throw new Error('variable ' + name + ' must be a string');
    }
    const v = normalizeValue(vars[name]);
    if (v === '') {
      throw new Error('variable ' + name + ' is empty (pass "(none)" for no content)');
    }
    values[name] = truncateValue(name, v, row);
  }

  // One pass per part; inserted values are never scanned again. Function replacer keeps `$` literal.
  const fill = (part: string): string =>
    part.replace(/\{\{([a-z][a-z0-9_]*)\}\}/g, (_, n: string) => values[n]);

  return { system: fill(system), user: fill(user) };
}
