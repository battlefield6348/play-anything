import { AppError } from '@domain/errors';
import type { NextFunction, Request, Response } from 'express';

export function handleError(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  res.status(err instanceof AppError ? err.status : 500).json({ error: err.message });
}
