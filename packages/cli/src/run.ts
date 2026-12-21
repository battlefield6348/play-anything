// The `play-anything` command. Exit codes: 0 done (also when partial), 1 usage, path or config
// error, 2 internal error. No SIGINT handler: a handler cannot run while a stage does synchronous
// work, so Ctrl-C would wait for it; Node's default ends the process at once (shells report 130),
// and nothing is written because the graph is written atomically after the last stage.
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  createSafeFs,
  prepareOutputDir,
  readUserFile,
  SafeFsError,
  writeFileAtomic,
  type SafeFs,
} from '@play-anything/analyzer-core';
import { invariantErrors, type Diagnostic } from '@play-anything/model';
import { analyze } from './analyze.js';
import {
  checkPatterns,
  ConfigError,
  merge,
  parseRepoConfig,
  parseUserConfig,
  type SettingsPatch,
} from './config.js';
import { serve } from './serve/command.js';
import type { Server } from './serve/server.js';
import { version } from './version.js';

export interface Io {
  stdout: (line: string) => void;
  stderr: (line: string) => void;
  env: Record<string, string | undefined>;
  cwd: string;
  /** Gets the started server (`serve`), so tests can close it; the CLI leaves it running. */
  onServer?: (server: Server) => void;
}

const USAGE = `Usage: play-anything analyze [path] [options]
       play-anything serve [path] [--graph <file>] [--port <n>]

analyze options:
  --out <file>            Where to write the graph (default: <path>/.play-anything/graph.json)
  --tsconfig <path>       tsconfig to use, relative to <path>
  --include <pattern>     Only analyze matching files (gitignore syntax; repeatable)
  --exclude <pattern>     Skip matching files (gitignore syntax; repeatable)
  --max-files <n>         File limit
  --max-file-size <bytes> Per-file size limit
  --time-limit <seconds>  Total time limit; the graph is then marked partial

serve options:
  --graph <file>          The graph to open (default: <path>/.play-anything/graph.json)
  --port <n>              Port on 127.0.0.1 (default: any free port)

  -h, --help              Show this help
  -v, --version           Show the version`;

const positive = (value: string | undefined, flag: string) => {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new ConfigError(`${flag} must be a positive number`);
  return n;
};

const SERVE_OPTIONS = new Set(['graph', 'port']);
const ANALYZE_OPTIONS = new Set([
  'out',
  'tsconfig',
  'include',
  'exclude',
  'max-files',
  'max-file-size',
  'time-limit',
]);

export async function run(argv: string[], io: Io): Promise<number> {
  let args;
  try {
    args = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        out: { type: 'string' },
        tsconfig: { type: 'string' },
        include: { type: 'string', multiple: true },
        exclude: { type: 'string', multiple: true },
        'max-files': { type: 'string' },
        'max-file-size': { type: 'string' },
        'time-limit': { type: 'string' },
        graph: { type: 'string' },
        port: { type: 'string' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (error) {
    io.stderr(`${(error as Error).message}\n\n${USAGE}`);
    return 1;
  }
  const { values, positionals } = args;
  if (values.version) {
    io.stdout(version);
    return 0;
  }
  const [command, target = '.', ...extra] = positionals;
  if (values.help || command === undefined) {
    (values.help ? io.stdout : io.stderr)(USAGE);
    return values.help ? 0 : 1;
  }
  // Each command takes only its own options, so a typo or a misplaced flag is not silently ignored.
  const own = command === 'serve' ? SERVE_OPTIONS : ANALYZE_OPTIONS;
  const foreign = Object.keys(values).filter((k) => !own.has(k) && k !== 'help' && k !== 'version');
  if (foreign.length > 0 && (command === 'serve' || command === 'analyze')) {
    io.stderr(`${command} does not take --${foreign.join(', --')}\n\n${USAGE}`);
    return 1;
  }
  if (command === 'serve' && extra.length === 0) {
    let server;
    try {
      const port = positive(values.port, '--port');
      if (port !== undefined && (!Number.isInteger(port) || port > 65535))
        throw new ConfigError('--port must be a port number');
      server = await serve({
        root: resolve(io.cwd, target),
        ...(values.graph === undefined ? {} : { graph: resolve(io.cwd, values.graph) }),
        ...(port === undefined ? {} : { port }),
        stdout: io.stdout,
        stderr: io.stderr,
      });
    } catch (error) {
      io.stderr((error as Error).message);
      return 1;
    }
    io.onServer?.(server);
    return 0;
  }
  if (command !== 'analyze' || extra.length > 0) {
    io.stderr(`Unknown command: ${[command, ...extra].join(' ')}\n\n${USAGE}`);
    return 1;
  }

  const root = resolve(io.cwd, target);
  try {
    const flags: SettingsPatch = {
      ...(values.include ? { include: checkPatterns(values.include, '--include') } : {}),
      ...(values.exclude ? { exclude: checkPatterns(values.exclude, '--exclude') } : {}),
      ...(values.tsconfig === undefined ? {} : { tsconfig: values.tsconfig }),
    };
    const limits = {
      maxFiles: positive(values['max-files'], '--max-files'),
      maxFileSize: positive(values['max-file-size'], '--max-file-size'),
      timeLimit: positive(values['time-limit'], '--time-limit'),
    };
    for (const [key, value] of Object.entries(limits))
      if (value !== undefined) Object.assign(flags, { [key]: value });

    const configDir = join(io.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'play-anything');
    let userText: string | undefined;
    try {
      userText = readUserFile(join(configDir, 'config.json'));
    } catch (error) {
      throw new ConfigError(`${join(configDir, 'config.json')}: ${(error as Error).message}`);
    }
    const user =
      userText === undefined ? {} : parseUserConfig(userText, join(configDir, 'config.json'));

    let fs: SafeFs;
    try {
      fs = createSafeFs(root);
      if (fs.kindOf('.') !== 'directory') throw new Error();
    } catch {
      io.stderr(`Not a folder: ${root}`);
      return 1;
    }
    const maxFileSize = flags.maxFileSize ?? user.maxFileSize;
    if (maxFileSize !== undefined) fs = createSafeFs(root, { maxFileSize });

    const diagnostics: Diagnostic[] = [];
    let repo: SettingsPatch = {};
    let repoText: string | undefined;
    try {
      repoText = fs.readText('play-anything.json');
    } catch (error) {
      if (!(error instanceof SafeFsError)) throw error;
      if (error.code !== 'not-found')
        diagnostics.push({
          code: 'config-ignored',
          severity: 'warning',
          message: `play-anything.json skipped: ${error.code}`,
        });
    }
    if (repoText !== undefined) {
      const parsed = parseRepoConfig(repoText);
      repo = parsed.settings;
      diagnostics.push(...parsed.diagnostics);
      for (const d of parsed.diagnostics) io.stderr(`warning: ${d.message}`);
    }
    const settings = merge(flags, user, repo);

    const out =
      values.out === undefined
        ? join(root, '.play-anything', 'graph.json')
        : resolve(io.cwd, values.out);
    io.stderr(`Analyzing ${root}`);
    const graph = await analyze({
      fs,
      name: basename(root),
      settings,
      diagnostics,
      progress: io.stderr,
    });
    const errors = invariantErrors(graph);
    if (errors.length > 0) {
      io.stderr(
        `Internal error: the graph breaks ${errors.length} invariants; nothing written\n${errors.slice(0, 10).join('\n')}`,
      );
      return 2;
    }
    try {
      prepareOutputDir(dirname(out));
      writeFileAtomic(out, `${JSON.stringify(graph, null, 2)}\n`);
    } catch (error) {
      io.stderr(`Cannot write ${out}: ${(error as Error).message}`);
      return 1;
    }
    const warnings = graph.diagnostics.filter((d) => d.severity !== 'info').length;
    io.stderr(
      `Wrote ${out}: ${graph.nodes.length} nodes, ${graph.edges.length} edges, ${warnings} warnings` +
        (graph.analysis.partial ? ' (partial: a limit was reached)' : ''),
    );
    return 0;
  } catch (error) {
    if (error instanceof ConfigError) {
      io.stderr(error.message);
      return 1;
    }
    io.stderr(`Internal error: ${(error as Error).stack ?? String(error)}`);
    return 2;
  }
}
