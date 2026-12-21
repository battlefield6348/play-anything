// The `play-anything` command. Exit codes: 0 done (also when partial), 1 usage, path or config
// error, 2 internal error, 130 interrupted (SIGINT; nothing is written).
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  createSafeFs,
  prepareOutputDir,
  SafeFsError,
  writeFileAtomic,
  type SafeFs,
} from '@play-anything/analyzer-core';
import { invariantErrors, type Diagnostic } from '@play-anything/model';
import { analyze } from './analyze.js';
import {
  ConfigError,
  merge,
  parseRepoConfig,
  parseUserConfig,
  type SettingsPatch,
} from './config.js';
import { version } from './version.js';

export interface Io {
  stdout: (line: string) => void;
  stderr: (line: string) => void;
  env: Record<string, string | undefined>;
  cwd: string;
}

const USAGE = `Usage: play-anything analyze [path] [options]

Options:
  --out <file>            Where to write the graph (default: <path>/.play-anything/graph.json)
  --tsconfig <path>       tsconfig to use, relative to <path>
  --include <pattern>     Only analyze matching files (gitignore syntax; repeatable)
  --exclude <pattern>     Skip matching files (gitignore syntax; repeatable)
  --max-files <n>         File limit
  --max-file-size <bytes> Per-file size limit
  --time-limit <seconds>  Total time limit; the graph is then marked partial
  -h, --help              Show this help
  -v, --version           Show the version`;

const positive = (value: string | undefined, flag: string) => {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new ConfigError(`${flag} must be a positive number`);
  return n;
};

/** Reads `name` in `dir` through SafeFs; undefined when the folder or file is absent. */
function readOptional(dir: string, name: string): string | undefined {
  let fs: SafeFs;
  try {
    fs = createSafeFs(dir);
  } catch {
    return undefined; // no such folder
  }
  try {
    return fs.readText(name);
  } catch (error) {
    if (error instanceof SafeFsError && error.code === 'not-found') return undefined;
    throw error;
  }
}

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
  if (command !== 'analyze' || extra.length > 0) {
    io.stderr(`Unknown command: ${[command, ...extra].join(' ')}\n\n${USAGE}`);
    return 1;
  }

  const root = resolve(io.cwd, target);
  const controller = new AbortController();
  const onSigint = () => {
    if (controller.signal.aborted) process.exit(130); // second Ctrl-C: stop now
    io.stderr('Interrupted; stopping (Ctrl-C again to quit at once)');
    controller.abort();
  };
  process.on('SIGINT', onSigint);
  try {
    const flags: SettingsPatch = {
      ...(values.include ? { include: values.include } : {}),
      ...(values.exclude ? { exclude: values.exclude } : {}),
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
    const userText = readOptional(configDir, 'config.json');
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
      signal: controller.signal,
      progress: io.stderr,
    });
    const errors = invariantErrors(graph);
    if (errors.length > 0) {
      io.stderr(
        `Internal error: the graph breaks ${errors.length} invariants; nothing written\n${errors.slice(0, 10).join('\n')}`,
      );
      return 2;
    }
    if (controller.signal.aborted) return 130; // Ctrl-C after the last checkpoint: still write nothing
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
    if (controller.signal.aborted) {
      io.stderr('Interrupted; nothing written');
      return 130;
    }
    if (error instanceof ConfigError) {
      io.stderr(error.message);
      return 1;
    }
    io.stderr(`Internal error: ${(error as Error).stack ?? String(error)}`);
    return 2;
  } finally {
    process.off('SIGINT', onSigint);
  }
}
