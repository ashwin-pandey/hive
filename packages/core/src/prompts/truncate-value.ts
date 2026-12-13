import type { PlaceholderRow } from './parse-placeholder-table';

export const TRUNCATION_MARKER = '[truncated]';

/** Applies a placeholder row's truncation rule to an already normalized value. Lengths are UTF-16 code units. */
export function truncateValue(name: string, value: string, row: PlaceholderRow): string {
  if (value.length <= row.max) return value;

  if (row.truncation === 'error') {
    throw new Error(
      'variable ' + name + ' exceeds max ' + row.max + ' (length ' + value.length + ', truncation error)',
    );
  }

  // Marker is 11 characters plus one newline.
  const keep = row.max - (TRUNCATION_MARKER.length + 1);

  if (row.truncation === 'head') {
    let cut = value.slice(0, keep);
    if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
    return cut + '\n' + TRUNCATION_MARKER;
  }

  // 'tail'
  let cut = value.slice(value.length - keep);
  if (/^[\uDC00-\uDFFF]/.test(cut)) cut = cut.slice(1);
  return TRUNCATION_MARKER + '\n' + cut;
}
