import { Router } from 'express';
import { loanController } from '../container';
import { requireRole } from '../middleware/require-role';

export const loanRouter = Router();

loanRouter.post('/', loanController.borrow);
loanRouter.delete('/:id', requireRole('staff'), loanController.giveBack);
