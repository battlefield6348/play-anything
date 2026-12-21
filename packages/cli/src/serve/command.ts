// `play-anything serve [path]`: opens the graph `analyze` wrote in the Viewer.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSafeFs, readUserFile, SafeFsError, type SafeFs } from '@play-anything/analyzer-core';
import { ID_PREFIX, type Graph } from '@play-anything/model';
import { startServer, type Server } from './server.js';

const MAX_GRAPH = 512 * 1024 * 1024;
const MAX_ASSET = 16 * 1024 * 1024;

export interface ServeArgs {
  root: string;
  /** A graph file the user named; default: <root>/.play-anything/graph.json, read through SafeFs. */
  graph?: string;
  port?: number;
  stdout: (line: string) => void;
  stderr: (line: string) => void;
}

/** The built Viewer, from the viewer package. Our own installed files: pnpm may hard-link them. */
function viewerApp(): SafeFs {
  const pkg = fileURLToPath(import.meta.resolve('@play-anything/viewer/package.json'));
  const app = join(dirname(pkg), 'dist/app');
  try {
    const fs = createSafeFs(app, { maxFileSize: MAX_ASSET, allowHardLinks: true });
    fs.readText('index.html');
    return fs;
  } catch {
    throw new Error(`The Viewer is not built (${app}); run pnpm build`);
  }
}

/** Starts the server; it runs until the process ends (Ctrl-C). Throws Error with a user-facing message. */
export async function serve(args: ServeArgs): Promise<Server> {
  let repo: SafeFs;
  try {
    repo = createSafeFs(args.root, { maxFileSize: MAX_GRAPH });
  } catch {
    throw new Error(`Not a folder: ${args.root}`);
  }
  let text: string | undefined;
  try {
    text =
      args.graph === undefined
        ? repo.readText('.play-anything/graph.json')
        : readUserFile(args.graph, MAX_GRAPH);
  } catch (error) {
    if (error instanceof SafeFsError && error.code === 'not-found')
      throw new Error('No graph at .play-anything/graph.json; run play-anything analyze first');
    const reason = error instanceof SafeFsError ? error.code : (error as Error).message;
    throw new Error(`Cannot read the graph: ${reason}`);
  }
  if (text === undefined) throw new Error(`No graph at ${args.graph}`);
  let graph: Partial<Graph>;
  try {
    graph = JSON.parse(text) as Partial<Graph>;
  } catch {
    throw new Error('The graph is not valid JSON; run play-anything analyze again');
  }
  // The Viewer itself checks the schema version; the server only needs the file list. A file
  // node's path is its id after the prefix (file nodes carry no location). The list is only as
  // trustworthy as the graph; SafeFs still keeps every read inside the repository.
  const prefix = `${ID_PREFIX.file}:`;
  const files = new Set<string>();
  for (const node of Array.isArray(graph.nodes) ? graph.nodes : [])
    if (node?.kind === 'file' && typeof node.id === 'string' && node.id.startsWith(prefix))
      files.add(node.id.slice(prefix.length));

  const server = await startServer({
    repo: createSafeFs(args.root), // source files: the normal size limit
    graphJson: text,
    files,
    app: viewerApp(),
    ...(args.port === undefined ? {} : { port: args.port }),
  });
  args.stderr(`Serving ${args.root} (${files.size} files); press Ctrl-C to stop`);
  args.stdout(server.url);
  return server;
}
