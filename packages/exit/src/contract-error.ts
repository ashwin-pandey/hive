export class ContractError extends Error {
  errors: string[];

  constructor(errors: string[]) {
    super('invalid contract: ' + errors.join('; '));
    this.name = 'ContractError';
    this.errors = errors;
  }
}
