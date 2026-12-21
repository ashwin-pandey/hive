import { describe, expect, it } from 'vitest';
import { activeGithubAccount } from '../../src/lib/github-account';

const TWO = `github.com
  ✓ Logged in to github.com account ashwin-pandey-ss (keyring)
  - Active account: false
  - Git operations protocol: https

  ✓ Logged in to github.com account ashwin-pandey (keyring)
  - Active account: true
  - Git operations protocol: https`;

describe('activeGithubAccount', () => {
  it('picks the account marked active, whichever comes first', () => {
    expect(activeGithubAccount(TWO)).toBe('ashwin-pandey');
  });
  it('a single account without an Active line is that account', () => {
    expect(activeGithubAccount('github.com\n  ✓ Logged in to github.com account solo (keyring)')).toBe('solo');
  });
  it('several accounts and none marked active is unknown', () => {
    expect(activeGithubAccount('Logged in to github.com account a (x)\nLogged in to github.com account b (x)')).toBeNull();
  });
  it('text that names no account is unknown', () => {
    expect(activeGithubAccount('You are not logged in')).toBeNull();
  });
});
