/**
 * Joins stdout, stderr and extra marker lines into one text.
 *
 * Trailing newlines are stripped from stdout and stderr first. Empty parts are
 * skipped. The result is "" when there is nothing to show. Pure function.
 */
export function combineOutput(stdout: string, stderr: string, markers: string[]): string {
  const out = stdout.replace(/\n+$/, '');
  const err = stderr.replace(/\n+$/, '');

  const parts: string[] = [];
  if (out !== '') {
    parts.push(out);
  }
  if (err !== '') {
    parts.push('--- stderr ---\n' + err);
  }
  for (const marker of markers) {
    parts.push(marker);
  }

  return parts.join('\n');
}
