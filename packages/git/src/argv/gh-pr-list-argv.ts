// Spec row G2: list pull requests for a head branch.
export function ghPrListArgv(repo: string, head: string): string[] {
  return ['gh', 'pr', 'list', '--repo', repo, '--head', head, '--state', 'all', '--json', 'url,state', '--limit', '20'];
}
