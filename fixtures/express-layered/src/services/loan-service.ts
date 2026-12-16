import { notFound } from '@domain/errors';
import type { Loan } from '@domain/types';
import type { LoanRepository } from '../repositories/loan-repository';
import type { ToolService } from './tool-service';

export class LoanService {
  constructor(
    private readonly loans: LoanRepository,
    private readonly toolService: ToolService,
  ) {}

  borrow(toolId: string, member: string): Loan {
    const tool = this.toolService.getTool(toolId);
    return this.loans.insert({ toolId: tool.id, member });
  }

  giveBack(id: string): void {
    if (!this.loans.remove(id)) throw notFound('loan', id);
  }
}
