import { readFileSync } from 'node:fs';
import type { Tool } from '@domain/types';
import type { ToolRepository } from './tool-repository';

export class FileToolRepository implements ToolRepository {
  constructor(private readonly path: string) {}

  all(): Tool[] {
    return this.load();
  }

  find(id: string): Tool | undefined {
    return this.load().find((tool) => tool.id === id);
  }

  private load(): Tool[] {
    return parseTools(readFileSync(this.path, 'utf8'));
  }
}

function parseTools(text: string): Tool[] {
  return JSON.parse(text);
}
