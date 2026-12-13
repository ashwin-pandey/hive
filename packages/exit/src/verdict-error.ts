export class VerdictError extends Error {
  errors: string[];

  constructor(errors: string[]) {
    super('invalid verdict: ' + errors.join('; '));
    this.name = 'VerdictError';
    this.errors = errors;
  }
}
