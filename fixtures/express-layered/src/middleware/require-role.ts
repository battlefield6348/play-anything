import { AppError } from '@domain/errors';
import type { NextFunction, Request, Response } from 'express';

export function requireRole(role: string) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    if (res.locals.role !== role) throw new AppError(403, `requires ${role}`);
    next();
  };
}
