import type { Tool } from '@domain/types';
import type { ToolRepository } from './tool-repository';

export class MemoryToolRepository implements ToolRepository {
  private readonly tools = new Map<string, Tool>([['t1', { id: 't1', name: 'Drill' }]]);

  all(): Tool[] {
    return [...this.tools.values()];
  }

  find(id: string): Tool | undefined {
    return this.tools.get(id);
  }
}
