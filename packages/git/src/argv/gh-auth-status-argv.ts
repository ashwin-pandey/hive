// Spec row G1: check gh login state for github.com (exit 0 means logged in).
export function ghAuthStatusArgv(): string[] {
  return ['gh', 'auth', 'status', '--hostname', 'github.com'];
}
