import type { Request, Response } from 'express';

export function echo(req: Request, res: Response): void {
  res.json({ method: req.method, query: req.query });
}
