import type { NextFunction, Request, Response } from 'express';

let total = 0;

export function countRequest(_req: Request, res: Response, next: NextFunction): void {
  total += 1;
  res.set('x-request-count', String(total));
  next();
}
