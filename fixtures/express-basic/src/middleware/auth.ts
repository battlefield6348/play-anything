import type { NextFunction, Request, Response } from 'express';

export function requireApiKey(req: Request, res: Response, next: NextFunction): void {
  if (!req.get('x-api-key')) {
    res.status(401).json({ error: 'missing API key' });
    return;
  }
  next();
}
