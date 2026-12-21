// Loading graph.json. The Viewer refuses a file whose schemaVersion major differs from its own
// (codebase-model.md §5) and asks for a new analysis instead of showing a half-understood graph.
import { SCHEMA_VERSION, type Graph } from '@play-anything/model';

export type LoadResult =
  | { kind: 'ok'; graph: Graph }
  | { kind: 'incompatible'; found: string; expected: string }
  | { kind: 'error'; message: string };

// SemVer, pre-release and build suffixes included (a future 1.0.0-rc.1 still gets the re-analyze message).
const major = (version: string) => /^(\d+)\.\d+\.\d+(?:[-+][\w.+-]*)?$/.exec(version)?.[1];
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Checks what was parsed from graph.json: a version this Viewer reads, and the top-level shape. */
export function checkGraph(value: unknown): LoadResult {
  if (!isObject(value)) return { kind: 'error', message: 'graph.json is not a JSON object' };
  const graph = value as Partial<Graph>;
  const found = typeof graph.schemaVersion === 'string' ? graph.schemaVersion : undefined;
  if (found === undefined || major(found) === undefined)
    return { kind: 'error', message: 'graph.json has no valid schemaVersion' };
  if (major(found) !== major(SCHEMA_VERSION))
    return { kind: 'incompatible', found, expected: SCHEMA_VERSION };
  for (const key of ['nodes', 'edges', 'flows', 'diagnostics'] as const)
    if (!Array.isArray(graph[key]))
      return { kind: 'error', message: `graph.json has no ${key} list` };
  // What the Viewer reads before rendering; a file that fails here would otherwise blank the page.
  const { repository, analysis, diagnostics } = value;
  if (
    !isObject(repository) ||
    typeof repository.name !== 'string' ||
    !['string', 'undefined'].includes(typeof repository.commit) ||
    !isObject(analysis) ||
    typeof analysis.startedAt !== 'string' ||
    !(diagnostics as unknown[]).every((d) => isObject(d) && typeof d.severity === 'string')
  )
    return {
      kind: 'error',
      message: 'graph.json has a malformed repository, analysis or diagnostics section',
    };
  return { kind: 'ok', graph: graph as Graph };
}

/**
 * Fetches graph.json from the Viewer's own origin (serve or export; CSP connect-src 'self'),
 * passing on the page's query: serve's start URL carries the token graph.json needs.
 */
export async function loadGraph(
  url = `graph.json${globalThis.location?.search ?? ''}`,
): Promise<LoadResult> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    return { kind: 'error', message: 'Could not load graph.json' };
  }
  if (!response.ok)
    return { kind: 'error', message: `Could not load graph.json (HTTP ${response.status})` };
  try {
    return checkGraph(await response.json());
  } catch {
    return { kind: 'error', message: 'graph.json is not valid JSON' };
  }
}
