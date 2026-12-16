export function withRetry<T>(attempts: number, task: () => T): T {
  try {
    return task();
  } catch (error) {
    if (attempts <= 1) throw error;
    return withRetry(attempts - 1, task);
  }
}
