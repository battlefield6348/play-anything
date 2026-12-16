import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { loanRouter } from './loans';
import { toolRouter } from './tools';

export const apiRouter = Router();

apiRouter.use('/tools', toolRouter);
apiRouter.use('/loans', authenticate, loanRouter);
