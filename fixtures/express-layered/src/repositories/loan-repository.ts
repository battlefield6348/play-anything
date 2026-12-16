import type { Loan } from '@domain/types';

export class LoanRepository {
  private readonly loans = new Map<string, Loan>();

  insert(input: Omit<Loan, 'id'>): Loan {
    const loan = { ...input, id: this.nextId() };
    this.loans.set(loan.id, loan);
    return loan;
  }

  remove(id: string): boolean {
    return this.loans.delete(id);
  }

  private nextId(): string {
    return `loan-${this.loans.size + 1}`;
  }
}
