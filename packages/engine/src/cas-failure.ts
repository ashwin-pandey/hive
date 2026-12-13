/** Thrown inside a transaction when a compare-and-set update changed no row; the transaction rolls back and the caller reports `cas`. */
export class CasFailure extends Error {
  constructor() {
    super('compare-and-set failed');
    this.name = 'CasFailure';
  }
}
