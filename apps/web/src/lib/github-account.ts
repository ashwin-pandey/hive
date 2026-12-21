/**
 * The gh account Hive acts as, read from `gh auth status` text: the account whose block says "Active account: true".
 * Null when the text does not say (one account without the line, or logged out).
 */
export function activeGithubAccount(message: string): string | null {
  const blocks = message.split(/(?=Logged in to [^\s]+ account )/);
  let only: string | null = null;
  let count = 0;
  for (const block of blocks) {
    const m = /Logged in to [^\s]+ account ([^\s(]+)/.exec(block);
    if (m === null || m[1] === undefined) continue;
    count += 1;
    only = m[1];
    if (/Active account:\s*true/.test(block)) return m[1];
  }
  return count === 1 ? only : null;
}
