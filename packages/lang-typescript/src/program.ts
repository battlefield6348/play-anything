import { posix } from 'node:path';
import ts from 'typescript';
import { createSafeFs, SafeFsError, type SafeFs } from '@play-anything/analyzer-core';
import type { Diagnostic } from '@play-anything/model';

// TypeScript sees the repository under this virtual root and reaches it only through SafeFs.
export const VIRTUAL_ROOT = '/__repo__';

const CODE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const LIB = /^lib\.[\w.-]+\.d\.ts$/;
// lib.dom.d.ts is about 2.3 MB.
const MAX_LIB_SIZE = 4 * 1024 * 1024;
// Settings that name output or trace paths; nothing is written, so they are dropped.
const DROPPED: (keyof ts.CompilerOptions)[] = [
  'outDir',
  'outFile',
  'declarationDir',
  'rootDir',
  'generateTrace',
  'tsBuildInfoFile',
  'configFilePath',
  'mapRoot',
  'sourceRoot',
];

export interface RepoProgram {
  program: ts.Program;
  /** Repo-relative path of a program file, or undefined for TypeScript's own lib files. */
  relative: (fileName: string) => string | undefined;
  diagnostics: Diagnostic[];
}

export interface RepoProgramOptions {
  /** Repo-relative tsconfig path. Default `tsconfig.json`. */
  tsconfig?: string;
}

/**
 * Builds a TypeScript Program over the discovered files (repository-analysis.md §3):
 * every repository read goes through SafeFs, `extends` may not leave the repository,
 * and plugins, type packages and emit are switched off.
 */
export function createRepoProgram(
  fs: SafeFs,
  files: readonly string[],
  options: RepoProgramOptions = {},
): RepoProgram {
  const diagnostics: Diagnostic[] = [];
  const note = (code: string, severity: Diagnostic['severity'], message: string, file?: string) =>
    diagnostics.push({
      code,
      severity,
      message: message.slice(0, 200),
      ...(file === undefined
        ? {}
        : { location: { file, startLine: 1, startCol: 1, endLine: 1, endCol: 1 } }),
    });

  const relative = (fileName: string) =>
    fileName === VIRTUAL_ROOT
      ? '.'
      : fileName.startsWith(`${VIRTUAL_ROOT}/`)
        ? fileName.slice(VIRTUAL_ROOT.length + 1)
        : undefined;
  const refused = new Set<string>();
  const read = (fileName: string): string | undefined => {
    const path = relative(fileName);
    if (path === undefined) return undefined;
    try {
      return fs.readText(path);
    } catch (error) {
      if (!(error instanceof SafeFsError)) throw error;
      if (error.code !== 'not-found' && !refused.has(path)) {
        refused.add(path);
        note(`file-${error.code}`, 'warning', `Not analyzed: ${error.code}`, path);
      }
      return undefined;
    }
  };
  const kind = (fileName: string) => {
    const path = relative(fileName);
    return path === undefined ? undefined : fs.kindOf(path);
  };

  // TypeScript's own lib.*.d.ts, read through a second SafeFs on the installed package; never ts.sys.
  const libDir = posix.dirname(ts.getDefaultLibFilePath({}));
  // The installed TypeScript package, not the repository: pnpm hard-links its files from the store.
  const libFs = createSafeFs(libDir, { maxFileSize: MAX_LIB_SIZE, allowHardLinks: true });
  const libName = (fileName: string) =>
    posix.dirname(fileName) === libDir && LIB.test(posix.basename(fileName))
      ? posix.basename(fileName)
      : undefined;
  const readLib = (name: string) => {
    try {
      return libFs.readText(name);
    } catch (error) {
      if (!(error instanceof SafeFsError)) throw error;
      note(`lib-${error.code}`, 'error', `TypeScript lib file not loaded: ${error.code}`);
      return undefined;
    }
  };
  // Code files outside Discover's list (excluded, generated, past the limit) stay out of the program.
  const roots = files.filter((f) => CODE.test(f)).map((f) => `${VIRTUAL_ROOT}/${f}`);
  const discovered = new Set(roots);
  const allowed = (fileName: string) => !CODE.test(fileName) || discovered.has(fileName);
  const exists = (f: string) => {
    const lib = libName(f);
    return lib !== undefined ? libFs.kindOf(lib) === 'file' : allowed(f) && kind(f) === 'file';
  };
  const readAny = (f: string) => {
    const lib = libName(f);
    return lib !== undefined ? readLib(lib) : allowed(f) ? read(f) : undefined;
  };

  const config = readConfig(options.tsconfig ?? 'tsconfig.json');
  const compilerOptions: ts.CompilerOptions = {
    ...config,
    // Never load code or type packages from the repository or its dependencies.
    plugins: [],
    types: [],
    typeRoots: [],
    noEmit: true,
    allowJs: true,
    skipLibCheck: true,
    incremental: false,
    composite: false,
  };
  for (const key of DROPPED) delete compilerOptions[key];
  // rootDirs entries inside the repository still merge folders; outside ones are dropped (and reported).
  if (compilerOptions.rootDirs) {
    compilerOptions.rootDirs = compilerOptions.rootDirs.filter((d) => relative(d) !== undefined);
  }

  const host: ts.CompilerHost = {
    useCaseSensitiveFileNames: () => true,
    getCanonicalFileName: (f) => f,
    getCurrentDirectory: () => VIRTUAL_ROOT,
    getNewLine: () => '\n',
    getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o),
    getDefaultLibLocation: () => libDir,
    fileExists: exists,
    readFile: readAny,
    directoryExists: (d) => kind(d) === 'directory',
    getDirectories: () => [],
    realpath: (f) => f,
    getSourceFile: (f, language) => {
      const text = readAny(f);
      return text === undefined ? undefined : ts.createSourceFile(f, text, language, true);
    },
    writeFile: () => {},
  };

  const program = ts.createProgram(roots, compilerOptions, host);
  return { program, relative, diagnostics };

  function readConfig(path: string): ts.CompilerOptions {
    if (fs.kindOf(path) !== 'file') {
      note('tsconfig-missing', 'warning', `No ${path}; using default compiler options`);
      return {};
    }
    const configName = `${VIRTUAL_ROOT}/${path}`;
    const parseHost: ts.ParseConfigHost = {
      useCaseSensitiveFileNames: true,
      fileExists: (f) => kind(f) === 'file',
      readFile: read,
      // Root files come from Discover, so `include` / `files` never list the file system.
      readDirectory: () => [],
    };
    const text = read(configName);
    const parsedText: { config?: unknown; error?: ts.Diagnostic } = ts.parseConfigFileTextToJson(
      configName,
      text ?? '',
    );
    const { config, error } = parsedText;
    if (error || text === undefined) {
      note(
        'tsconfig-invalid',
        'warning',
        `${path} could not be read; using default compiler options`,
        path,
      );
      return {};
    }
    const configDir = posix.dirname(configName);
    const outside = (target: string) => {
      if (relative(target) !== undefined) return false;
      note('tsconfig-outside', 'warning', 'tsconfig points outside the repository; ignored', path);
      return true;
    };
    // `extends` by path is checked here, so each outside entry gets one clear diagnostic; package names are left to TypeScript.
    const raw = (typeof config === 'object' && config !== null ? config : {}) as {
      extends?: unknown;
    };
    if (raw.extends !== undefined) {
      const entries = (Array.isArray(raw.extends) ? raw.extends : [raw.extends]).filter(
        (e): e is string => typeof e === 'string',
      );
      raw.extends = entries.filter(
        (e) => !((e.startsWith('.') || e.startsWith('/')) && outside(posix.resolve(configDir, e))),
      );
    }
    const parsed = ts.parseJsonConfigFileContent(
      raw,
      parseHost,
      posix.dirname(configName),
      undefined,
      configName,
    );
    for (const d of parsed.errors) {
      // "No inputs were found" is expected: inputs come from Discover, not `include`.
      if (d.code === 18003) continue;
      const message = ts
        .flattenDiagnosticMessageText(d.messageText, ' ')
        .replaceAll(`${VIRTUAL_ROOT}/`, '');
      note('tsconfig-error', 'warning', message, path);
    }
    // Never resolved outside (the host refuses), but each rejected path gets a diagnostic.
    const pathsBase = parsed.options.baseUrl ?? configDir;
    [
      ...(parsed.options.baseUrl === undefined ? [] : [parsed.options.baseUrl]),
      ...(parsed.options.rootDirs ?? []),
      ...Object.values(parsed.options.paths ?? {})
        .flat()
        .map((target) => posix.resolve(pathsBase, target)),
      ...includes(parsed.raw).map((include) => posix.resolve(configDir, include)),
    ].forEach(outside);
    return parsed.options;
  }
}

function includes(raw: unknown): string[] {
  const include: unknown = (raw as { include?: unknown } | undefined)?.include;
  return Array.isArray(include) ? include.filter((i): i is string => typeof i === 'string') : [];
}
