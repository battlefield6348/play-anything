import express from 'express';
import { echo } from './handlers/system.js';
import { errorHandler } from './middleware/errors.js';
import { requestLogger } from './middleware/logger.js';
import authorsRouter from './routes/authors.js';
import { booksRouter } from './routes/books.js';

export const app = express();

// Registered before the logger, so the logger does not run for it.
app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

app.use(express.json());
app.use(requestLogger);

app.all('/echo', echo);
app.use('/books', booksRouter);
app.use('/authors', authorsRouter);

app.use(errorHandler);
