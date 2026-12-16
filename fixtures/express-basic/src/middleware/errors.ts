import type { NextFunction, Request, Response } from 'express';

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction): void {
  res.status(err instanceof HttpError ? err.status : 500).json({ error: err.message });
}
