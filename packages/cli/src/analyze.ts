// `analyze`: Discover → TS Program → extract, then the Graph (system-design.md §6).
import { discover, runPipeline, type SafeFs, type Stage } from '@play-anything/analyzer-core';
import {
  ANALYZER_ID,
  ANALYZER_VERSION,
  createRepoProgram,
  extract,
  type Extracted,
  type RepoProgram,
} from '@play-anything/lang-typescript';
import { SCHEMA_VERSION, type Diagnostic, type Graph } from '@play-anything/model';
import type { Settings } from './config.js';
import { readHead } from './head.js';
import { version } from './version.js';

interface State {
  files: string[];
  tsconfig?: string;
  program?: RepoProgram;
  extracted?: Extracted;
}

export interface AnalyzeOptions {
  fs: SafeFs;
  /** Repository name for the graph: its folder name. */
  name: string;
  settings: Settings;
  /** Diagnostics from reading the config, kept in the graph. */
  diagnostics: Diagnostic[];
  /** Cancels the analysis (the pipeline then rejects); the CLI itself relies on SIGINT's default. */
  signal?: AbortSignal;
  /** One line per stage, for progress on stderr. */
  progress: (line: string) => void;
}

const info = (code: string, message: string): Diagnostic => ({
  code,
  severity: 'info',
  message: message.slice(0, 200), // Label: a repository path inside must not break the schema
});

/**
 * The repository's own tsconfig.json at the root; otherwise the shallowest tsconfig.json
 * Discover kept (a monorepo with its app in packages/api/), with a diagnostic; otherwise none.
 */
export function pickTsconfig(files: readonly string[]): { path?: string; diagnostic?: Diagnostic } {
  if (files.includes('tsconfig.json')) return { path: 'tsconfig.json' };
  const [path] = files
    .filter((f) => f.endsWith('/tsconfig.json'))
    .sort((a, b) => a.split('/').length - b.split('/').length || (a < b ? -1 : 1));
  if (!path) return {};
  return {
    path,
    diagnostic: info(
      'tsconfig-selected',
      `No root tsconfig.json; using ${path} (set "tsconfig" to choose)`,
    ),
  };
}

export async function analyze(options: AnalyzeOptions): Promise<Graph> {
  const { fs, settings, progress } = options;
  const startedAt = new Date().toISOString();
  const stage = (name: string, run: Stage<State>['run']): Stage<State> => ({
    name,
    async run(state, ctx) {
      const began = performance.now();
      progress(`${name}…`);
      const next = await run(state, ctx);
      progress(`${name} done (${((performance.now() - began) / 1000).toFixed(1)} s)`);
      return next;
    },
  });

  const stages = [
    stage('discover', (state, ctx) => {
      const found = discover(fs, {
        maxFiles: ctx.limits.maxFiles,
        include: settings.include,
        exclude: settings.exclude,
      });
      ctx.diagnostics.push(...found.diagnostics);
      if (found.partial) ctx.partial = true;
      progress(`  ${found.files.length} files`);
      return { ...state, files: found.files };
    }),
    stage('program', (state, ctx) => {
      let tsconfig = settings.tsconfig;
      if (tsconfig === undefined) {
        const picked = pickTsconfig(state.files);
        tsconfig = picked.path;
        if (picked.diagnostic) ctx.diagnostics.push(picked.diagnostic);
      }
      const program = createRepoProgram(
        fs,
        state.files,
        tsconfig === undefined ? {} : { tsconfig },
      );
      ctx.diagnostics.push(...program.diagnostics);
      return { ...state, program, ...(tsconfig === undefined ? {} : { tsconfig }) };
    }),
    stage('extract', (state, ctx) => {
      const extracted = extract(state.program!, state.files);
      ctx.diagnostics.push(...extracted.diagnostics);
      if (extracted.diagnostics.length > 0) ctx.partial = true; // each one means missing calls
      progress(`  ${extracted.nodes.length} nodes, ${extracted.edges.length} edges`);
      return { ...state, extracted };
    }),
  ];

  const result = await runPipeline<State>({ files: [] }, stages, {
    ...(options.signal ? { signal: options.signal } : {}),
    limits: {
      ...(settings.maxFiles === undefined ? {} : { maxFiles: settings.maxFiles }),
      ...(settings.timeLimit === undefined ? {} : { timeMs: settings.timeLimit * 1000 }),
    },
  });

  const commit = readHead(fs);
  return {
    schemaVersion: SCHEMA_VERSION,
    repository: {
      name: options.name.slice(0, 200),
      ...(commit === undefined ? {} : { commit }),
      // shortcut: always false, because git status is never run on the repository (head.ts);
      // a git argument whitelist with fsmonitor and filters disabled could fill it in.
      dirty: false,
      root: '.',
    },
    analysis: {
      tool: 'play-anything',
      toolVersion: version,
      startedAt,
      analyzers: [{ id: ANALYZER_ID, version: ANALYZER_VERSION }],
      config: { include: settings.include, exclude: settings.exclude },
      ...(result.partial ? { partial: true } : {}),
    },
    nodes: result.state.extracted?.nodes ?? [],
    edges: result.state.extracted?.edges ?? [],
    flows: [],
    diagnostics: [
      ...options.diagnostics,
      info(
        'dirty-unchecked',
        'Uncommitted changes are not checked: git is not run on the repository',
      ),
      ...result.diagnostics,
    ],
  };
}
