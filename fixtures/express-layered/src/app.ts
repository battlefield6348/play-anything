import express from 'express';
import { handleError } from './middleware/errors';
import { requestId } from './middleware/request-id';
import { apiRouter } from './routes';

export function createApp() {
  const app = express();
  app.use(express.json());
  app.use(requestId);
  app.use('/api', apiRouter);
  app.use(handleError);
  return app;
}
