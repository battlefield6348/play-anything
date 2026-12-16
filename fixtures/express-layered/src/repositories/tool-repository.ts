import type { Tool } from '@domain/types';

export interface ToolRepository {
  all(): Tool[];
  find(id: string): Tool | undefined;
}
