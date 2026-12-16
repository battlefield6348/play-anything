import { notFound } from '@domain/errors';
import type { Tool } from '@domain/types';
import type { ToolRepository } from '../repositories/tool-repository';

export class ToolService {
  constructor(private readonly tools: ToolRepository) {}

  listTools(): Tool[] {
    return this.tools.all();
  }

  getTool(id: string): Tool {
    const tool = this.tools.find(id);
    if (!tool) throw notFound('tool', id);
    return tool;
  }
}
