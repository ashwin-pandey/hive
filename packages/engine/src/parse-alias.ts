// Turns the text of a shell alias (what `alias name` prints) into an executable, leading arguments and environment variables.
// Pure. Only the plain shape `VAR=value ... command args ...` is accepted; anything that needs a real shell is refused.

export interface ExpandedCommand { bin: string; args: string[]; env: Record<string, string> }
export type ParseResult = { ok: true; value: ExpandedCommand } | { ok: false; error: string };

type Word = { text: string; quoted: boolean };

/** Splits shell words, honouring '...', "..." and backslash. `$HOME`, `${HOME}` and a leading `~` are expanded; other variables are refused. */
function splitWords(text: string, home: string): { ok: true; words: Word[] } | { ok: false; error: string } {
  const words: Word[] = [];
  let cur = '';
  let inWord = false;
  let quoted = false;
  let i = 0;
  const flush = (): void => {
    if (inWord) words.push({ text: cur, quoted });
    cur = '';
    inWord = false;
    quoted = false;
  };
  const expandVar = (at: number): { ok: true; next: number; value: string } | { ok: false; error: string } => {
    const m = /^\$(?:\{HOME\}|HOME)(?![A-Za-z0-9_])/.exec(text.slice(at));
    if (m !== null) return { ok: true, next: at + m[0].length, value: home };
    const other = /^\$\{?([A-Za-z_][A-Za-z0-9_]*)/.exec(text.slice(at));
    return { ok: false, error: other !== null ? `it uses $${other[1]}, which Hive cannot expand (only $HOME)` : 'it uses shell syntax Hive cannot run' };
  };
  while (i < text.length) {
    const c = text[i] as string;
    if (c === "'") {
      const end = text.indexOf("'", i + 1);
      if (end === -1) return { ok: false, error: 'unbalanced quote' };
      cur += text.slice(i + 1, end);
      inWord = true;
      quoted = true;
      i = end + 1;
    } else if (c === '"') {
      i += 1;
      inWord = true;
      quoted = true;
      for (;;) {
        if (i >= text.length) return { ok: false, error: 'unbalanced quote' };
        const d = text[i] as string;
        if (d === '"') {
          i += 1;
          break;
        }
        if (d === '`' || (d === '$' && text[i + 1] === '(')) return { ok: false, error: 'it uses command substitution' };
        if (d === '$') {
          const r = expandVar(i);
          if (!r.ok) return r;
          cur += r.value;
          i = r.next;
        } else if (d === '\\' && i + 1 < text.length) {
          cur += text[i + 1];
          i += 2;
        } else {
          cur += d;
          i += 1;
        }
      }
    } else if (c === '\\' && i + 1 < text.length) {
      cur += text[i + 1];
      inWord = true;
      i += 2;
    } else if (c === ' ' || c === '\t') {
      flush();
      i += 1;
    } else if (c === '\n' || c === '\r' || c === ';' || c === '&' || c === '|' || c === '<' || c === '>' || c === '`' || c === '(' || c === ')') {
      return { ok: false, error: 'it chains, pipes or redirects commands, which Hive does not run' };
    } else if (c === '$') {
      if (text[i + 1] === '(') return { ok: false, error: 'it uses command substitution' };
      const r = expandVar(i);
      if (!r.ok) return r;
      cur += r.value;
      inWord = true;
      i = r.next;
    } else if (c === '~' && !inWord && (text[i + 1] === '/' || i + 1 >= text.length || text[i + 1] === ' ')) {
      cur += home;
      inWord = true;
      i += 1;
    } else if (c === '*' || c === '?' || c === '{') {
      return { ok: false, error: 'it uses wildcards or brace expansion' };
    } else {
      cur += c;
      inWord = true;
      i += 1;
    }
  }
  flush();
  return { ok: true, words };
}

const ASSIGN = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/s;

/** Expands the definition of an alias, for example `CLAUDE_CONFIG_DIR=$HOME/.claude-work claude --verbose`. */
export function parseAliasDefinition(definition: string, home: string): ParseResult {
  const split = splitWords(definition.trim(), home);
  if (!split.ok) return { ok: false, error: split.error };
  const env: Record<string, string> = {};
  let k = 0;
  while (k < split.words.length) {
    const w = split.words[k] as Word;
    const m = ASSIGN.exec(w.text);
    if (m === null) break;
    env[m[1] as string] = m[2] as string;
    k += 1;
  }
  const rest = split.words.slice(k).map((w) => w.text);
  const bin = rest[0];
  if (bin === undefined || bin === '') return { ok: false, error: 'it does not name a program to run' };
  return { ok: true, value: { bin, args: rest.slice(1), env } };
}

/** Finds `name` in the output of `alias name` (zsh prints `name='...'`, bash prints `alias name='...'`) and returns its definition text. */
export function aliasDefinitionFrom(output: string, name: string): string | null {
  for (const raw of output.split('\n')) {
    const line = raw.trim();
    const body = line.startsWith('alias ') ? line.slice(6) : line;
    if (!body.startsWith(name + '=')) continue;
    const value = body.slice(name.length + 1);
    const outer = splitWords(value, '');
    // The value is shell-quoted by `alias`; unquote it once. A $HOME inside stays text for the second pass.
    if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) return value.slice(1, -1).replace(/'\\''/g, "'");
    if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) return value.slice(1, -1);
    return outer.ok && outer.words.length === 1 ? (outer.words[0] as Word).text : value;
  }
  return null;
}
