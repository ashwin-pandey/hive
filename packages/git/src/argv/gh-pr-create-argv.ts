// Spec row G3: create a pull request (draft when input.draft is true).
export function ghPrCreateArgv(input: {
  repo: string;
  base: string;
  head: string;
  title: string;
  body: string;
  draft: boolean;
}): string[] {
  const argv = [
    'gh',
    'pr',
    'create',
    '--repo',
    input.repo,
    '--base',
    input.base,
    '--head',
    input.head,
    '--title',
    input.title,
    '--body',
    input.body,
  ];
  if (input.draft) {
    argv.push('--draft');
  }
  return argv;
}
