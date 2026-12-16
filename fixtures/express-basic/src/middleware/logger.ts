import type { NextFunction, Request, Response } from 'express';

function formatLine(method: string, path: string): string {
  return `${method} ${path}`;
}

export function requestLogger(req: Request, _res: Response, next: NextFunction): void {
  console.log(formatLine(req.method, req.path));
  next();
}
