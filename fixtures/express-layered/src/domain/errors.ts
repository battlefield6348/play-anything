export class AppError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function notFound(kind: string, id: string): AppError {
  return new AppError(404, `${kind} ${id} not found`);
}
