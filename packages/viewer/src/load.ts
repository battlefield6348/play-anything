// Loading graph.json. The Viewer refuses a file whose schemaVersion major differs from its own
// (codebase-model.md §5) and asks for a new analysis instead of showing a half-understood graph.
import { SCHEMA_VERSION, type Graph } from '@play-anything/model';

export type LoadResult =
  | { kind: 'ok'; graph: Graph }
  | { kind: 'incompatible'; found: string; expected: string }
  | { kind: 'error'; message: string };

const major = (version: string) => /^(\d+)\.\d+\.\d+$/.exec(version)?.[1];

/** Checks what was parsed from graph.json: a version this Viewer reads, and the top-level shape. */
export function checkGraph(value: unknown): LoadResult {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return { kind: 'error', message: 'graph.json is not a JSON object' };
  const graph = value as Partial<Graph>;
  const found = typeof graph.schemaVersion === 'string' ? graph.schemaVersion : undefined;
  if (found === undefined || major(found) === undefined)
    return { kind: 'error', message: 'graph.json has no valid schemaVersion' };
  if (major(found) !== major(SCHEMA_VERSION))
    return { kind: 'incompatible', found, expected: SCHEMA_VERSION };
  for (const key of ['nodes', 'edges', 'flows', 'diagnostics'] as const)
    if (!Array.isArray(graph[key]))
      return { kind: 'error', message: `graph.json has no ${key} list` };
  if (typeof graph.repository !== 'object' || typeof graph.analysis !== 'object')
    return { kind: 'error', message: 'graph.json has no repository or analysis section' };
  return { kind: 'ok', graph: graph as Graph };
}

/** Fetches graph.json from the Viewer's own origin (serve or export; CSP connect-src 'self'). */
export async function loadGraph(url = 'graph.json'): Promise<LoadResult> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    return { kind: 'error', message: `Could not load ${url}` };
  }
  if (!response.ok)
    return { kind: 'error', message: `Could not load ${url} (HTTP ${response.status})` };
  try {
    return checkGraph(await response.json());
  } catch {
    return { kind: 'error', message: `${url} is not valid JSON` };
  }
}
