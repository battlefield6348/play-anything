import { AppError } from '@domain/errors';
import type { NextFunction, Request, Response } from 'express';

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const role = req.get('x-role');
  if (!role) throw new AppError(401, 'missing role');
  res.locals.role = role;
  next();
}
