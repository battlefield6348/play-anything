import type { NextFunction, Request, Response } from 'express';
import { HttpError } from './errors.js';

export function validateBook(req: Request, _res: Response, next: NextFunction): void {
  if (!req.body?.title || !req.body?.author) {
    throw new HttpError(400, 'title and author are required');
  }
  next();
}
