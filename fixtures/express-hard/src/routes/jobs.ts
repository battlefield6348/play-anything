import { Router } from 'express';
import { container } from '../container';
import { jobs } from '../controllers/jobs';
import { asyncHandler } from '../lib/async-handler';
import { countRequest } from '../lib/request-counter';

export const jobsRouter = Router();

jobsRouter.use(countRequest);
jobsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const runner = container.resolve('runner');
    res.status(201).json(runner.run(req.body));
  }),
);
jobsRouter.post('/:id/:action', jobs.act);
