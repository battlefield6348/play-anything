import type { LoanService } from '@services';
import type { Request, Response } from 'express';

export class LoanController {
  constructor(private readonly service: LoanService) {}

  borrow = (req: Request, res: Response): void => {
    const loan = this.service.borrow(req.body.toolId, req.body.member);
    res.status(201).json(loan);
  };

  giveBack = (req: Request<{ id: string }>, res: Response): void => {
    this.service.giveBack(req.params.id);
    res.status(204).end();
  };
}
