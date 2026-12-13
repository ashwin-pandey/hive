export type PolicyErrorCode =
  | 'unknown_preset'
  | 'invalid_role'
  | 'invalid_id'
  | 'unsafe_glob'
  | 'unsupported_glob'
  | 'reserved_glob';

export class PolicyError extends Error {
  code: PolicyErrorCode;
  detail: string;

  constructor(code: PolicyErrorCode, detail: string) {
    super(`${code}: ${detail}`);
    this.code = code;
    this.detail = detail;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
