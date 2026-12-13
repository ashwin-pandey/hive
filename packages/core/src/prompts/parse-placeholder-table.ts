export interface PlaceholderRow {
  name: string;
  type: string;                       // 'string' | 'text' | 'list' | 'json'
  max: number;                        // max_chars
  truncation: 'head' | 'tail' | 'error';
  used_by: string[];                  // prompt kinds
  source: string;
}

const BEGIN = '<!-- PLACEHOLDERS:BEGIN -->';
const END = '<!-- PLACEHOLDERS:END -->';

/** Parses the placeholder table between the PLACEHOLDERS marker comments (prompt-spec.md section 3). */
export function parsePlaceholderTable(markdown: string): Map<string, PlaceholderRow> {
  const begin = markdown.indexOf(BEGIN);
  const end = markdown.indexOf(END);
  if (begin === -1 || end === -1 || end < begin) {
    throw new Error('placeholder table markers not found');
  }

  const rows = new Map<string, PlaceholderRow>();
  const body = markdown.slice(begin + BEGIN.length, end);

  for (const line of body.split('\n')) {
    if (!line.startsWith('|')) continue;

    const parts = line.split('|');
    const cells = parts.slice(1, -1).map((cell) => cell.trim());
    if (cells.length !== 6) continue;

    const [rawName, type, maxCell, truncation, usedBy, source] = cells;
    if (rawName === 'name') continue;                 // header row
    if (/^-+$/.test(rawName)) continue;               // divider row

    const name = rawName.replace(/`/g, '');
    if (rows.has(name)) {
      throw new Error(`duplicate placeholder row ${name}`);
    }

    rows.set(name, {
      name,
      type,
      max: Number(maxCell),
      truncation: truncation as PlaceholderRow['truncation'],
      used_by: usedBy.split(',').map((kind) => kind.trim()),
      source,
    });
  }

  return rows;
}
