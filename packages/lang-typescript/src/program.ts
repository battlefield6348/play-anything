import { posix } from 'node:path';
import ts from 'typescript';
import { SafeFsError, type SafeFs } from '@play-anything/analyzer-core';
import type { Diagnostic } from '@play-anything/model';

// TypeScript sees the repository under this virtual root and reaches it only through SafeFs.
export const VIRTUAL_ROOT = '/__repo__';

const CODE = /\.(?:[cm]?[jt]s|[jt]sx)$/;

export interface RepoProgram {
  program: ts.Program;
  /** Repo-relative path of a program file, or undefined for TypeScript's own lib files. */
  relative(fileName: string): string | undefined;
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
  const read = (fileName: string): string | undefined => {
    const path = relative(fileName);
    if (path === undefined) return undefined;
    try {
      return fs.readText(path);
    } catch (error) {
      if (error instanceof SafeFsError) return undefined;
      throw error;
    }
  };
  const kind = (fileName: string) => {
    const path = relative(fileName);
    return path === undefined ? undefined : fs.kindOf(path);
  };

  // The only files read outside SafeFs: TypeScript's own lib.*.d.ts, from the installed package.
  const libDir = posix.dirname(ts.getDefaultLibFilePath({}));
  const isLib = (fileName: string) => fileName.startsWith(`${libDir}/`);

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
  delete compilerOptions.tsBuildInfoFile;
  delete compilerOptions.configFilePath;

  const host: ts.CompilerHost = {
    useCaseSensitiveFileNames: () => true,
    getCanonicalFileName: (f) => f,
    getCurrentDirectory: () => VIRTUAL_ROOT,
    getNewLine: () => '\n',
    getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o),
    getDefaultLibLocation: () => libDir,
    fileExists: (f) => (isLib(f) ? ts.sys.fileExists(f) : kind(f) === 'file'),
    readFile: (f) => (isLib(f) ? ts.sys.readFile(f) : read(f)),
    directoryExists: (d) => kind(d) === 'directory',
    getDirectories: () => [],
    realpath: (f) => f,
    getSourceFile: (f, language) => {
      const text = isLib(f) ? ts.sys.readFile(f) : read(f);
      return text === undefined ? undefined : ts.createSourceFile(f, text, language, true);
    },
    writeFile: () => {},
  };

  const roots = files.filter((f) => CODE.test(f)).map((f) => `${VIRTUAL_ROOT}/${f}`);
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
      readFile: (f) => {
        if (relative(f) === undefined) {
          note(
            'tsconfig-outside',
            'warning',
            'tsconfig extends a file outside the repository; ignored',
            path,
          );
          return undefined;
        }
        return read(f);
      },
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
    const parsed = ts.parseJsonConfigFileContent(
      config,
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
    const configDir = posix.dirname(configName);
    const pathsBase = parsed.options.baseUrl ?? configDir;
    const targets = [
      ...Object.values(parsed.options.paths ?? {})
        .flat()
        .map((target) => posix.resolve(pathsBase, target)),
      ...includes(parsed.raw).map((include) => posix.resolve(configDir, include)),
    ];
    for (const target of targets) {
      if (relative(target) === undefined) {
        note(
          'tsconfig-outside',
          'warning',
          'tsconfig points outside the repository; ignored',
          path,
        );
      }
    }
    return parsed.options;
  }
}

function includes(raw: unknown): string[] {
  const include: unknown = (raw as { include?: unknown } | undefined)?.include;
  return Array.isArray(include) ? include.filter((i): i is string => typeof i === 'string') : [];
}
