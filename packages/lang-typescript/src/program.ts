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
// Syntax or JSON nested deeper than this is not analyzed: TypeScript recurses over both, and
// runs out of stack somewhere above 1000 levels.
const MAX_DEPTH = 500;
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
  /**
   * The program file `specifier` names from `fileName`, as the program itself resolved it.
   * `guessed` when TypeScript could not and the fallback found it: a workspace package by name
   * (its `main` points at unbuilt `dist/`), or a `package.json#imports` entry TypeScript's module
   * resolution ignores. Such imports are inferred.
   */
  resolveModule: (
    specifier: string,
    fileName: string,
  ) => { fileName: string; guessed: boolean } | undefined;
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
  // One hostile file must not end the analysis: TypeScript and the extractor recurse over the
  // syntax tree, so a file nested too deeply is treated as missing.
  const parse = <T extends ts.SourceFile>(create: () => T, path: string): T | undefined => {
    try {
      const file = create();
      if (!deeperThan(file, MAX_DEPTH)) return file;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error; // the parser itself ran out of stack
    }
    note('file-too-deep', 'warning', 'Not analyzed: nested too deeply', path);
    return undefined;
  };
  const checked = new Set<string>();
  const refused = new Set<string>();
  const read = (fileName: string): string | undefined => {
    const path = relative(fileName);
    if (path === undefined) return undefined;
    try {
      const text = fs.readText(path);
      // Code is checked in getSourceFile; the rest (tsconfig, package.json, imported JSON) here,
      // because TypeScript parses it in several places.
      if (CODE.test(path) || checked.has(path)) return text;
      if (!refused.has(path) && parse(() => ts.parseJsonText(fileName, text), path)) {
        checked.add(path);
        return text;
      }
      refused.add(path);
      return undefined;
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
      if (text === undefined) return undefined;
      const create = () => ts.createSourceFile(f, text, language, true);
      const path = relative(f);
      return path === undefined ? create() : parse(create, path); // no path: TypeScript's own lib
    },
    writeFile: () => {},
  };

  // ---- module resolution: TypeScript's own first, then the fallback for unbuilt workspaces.
  const moduleHost: ts.ModuleResolutionHost = {
    fileExists: exists,
    readFile: readAny,
    directoryExists: (d) => kind(d) === 'directory',
    realpath: (f) => f,
    getCurrentDirectory: () => VIRTUAL_ROOT,
  };
  const json = (path: string): Record<string, unknown> | undefined => {
    const text = kind(path) === 'file' ? read(path) : undefined;
    try {
      const data: unknown = text === undefined ? undefined : JSON.parse(text);
      return data && typeof data === 'object' ? (data as Record<string, unknown>) : undefined;
    } catch {
      return undefined; // malformed package.json: no name, no import map
    }
  };
  // Only package.json files Discover kept (an ignored one neither names a package nor maps imports).
  const manifests = new Set(
    files.filter((f) => posix.basename(f) === 'package.json').map((f) => `${VIRTUAL_ROOT}/${f}`),
  );
  const packages = new Map<string, string>();
  for (const f of files) {
    if (posix.basename(f) !== 'package.json') continue;
    const name = json(`${VIRTUAL_ROOT}/${f}`)?.name;
    if (typeof name === 'string' && !packages.has(name))
      packages.set(name, posix.dirname(`${VIRTUAL_ROOT}/${f}`));
  }
  const source = (p: string) =>
    [
      p,
      p.replace(/\.[cm]?js$/, '.ts'),
      `${p}.ts`,
      `${p}.tsx`,
      `${p}.js`,
      `${p}/index.ts`,
      `${p}/index.js`,
    ].find((f) => CODE.test(f) && !f.endsWith('.d.ts') && discovered.has(f));
  const importMap = (spec: string, from: string) => {
    for (let d = posix.dirname(from); d.startsWith(VIRTUAL_ROOT); d = posix.dirname(d)) {
      if (!manifests.has(`${d}/package.json`)) continue;
      const imports = json(`${d}/package.json`)?.imports;
      if (imports === undefined) continue;
      if (!imports || typeof imports !== 'object') return undefined;
      for (const [key, value] of Object.entries(imports)) {
        const target =
          typeof value === 'string'
            ? value
            : value && typeof value === 'object'
              ? ['import', 'default', 'node']
                  .map((c) => (value as Record<string, unknown>)[c])
                  .find((v) => typeof v === 'string')
              : undefined;
        if (typeof target !== 'string') continue;
        const star = key.indexOf('*');
        const hit =
          star < 0
            ? key === spec
            : spec.length >= key.length - 1 &&
              spec.startsWith(key.slice(0, star)) &&
              spec.endsWith(key.slice(star + 1));
        if (!hit) continue;
        const part = star < 0 ? '' : spec.slice(star, spec.length - (key.length - star - 1));
        return source(posix.join(d, target.replace('*', part)));
      }
      return undefined;
    }
    return undefined;
  };
  const workspace = (spec: string) => {
    const name = [...packages.keys()]
      .filter((p) => spec === p || spec.startsWith(`${p}/`))
      .sort((a, b) => b.length - a.length)[0];
    if (name === undefined) return undefined;
    const dir = packages.get(name)!;
    const sub = spec.slice(name.length + 1);
    return sub
      ? (source(`${dir}/src/${sub}`) ?? source(`${dir}/${sub}`))
      : (source(`${dir}/src/index`) ?? source(`${dir}/index`));
  };
  const EXTENSIONS: [string, ts.Extension][] = [
    ['.d.ts', ts.Extension.Dts],
    ['.tsx', ts.Extension.Tsx],
    ['.ts', ts.Extension.Ts],
    ['.mts', ts.Extension.Mts],
    ['.cts', ts.Extension.Cts],
    ['.jsx', ts.Extension.Jsx],
    ['.js', ts.Extension.Js],
    ['.mjs', ts.Extension.Mjs],
    ['.cjs', ts.Extension.Cjs],
  ];
  const resolveModule = (spec: string, containingFile: string, opts = compilerOptions) => {
    const found = ts.resolveModuleName(spec, containingFile, opts, moduleHost).resolvedModule;
    if (found) return { fileName: found.resolvedFileName, guessed: false, found };
    const file = spec.startsWith('#') ? importMap(spec, containingFile) : workspace(spec);
    return file === undefined ? undefined : { fileName: file, guessed: true, found: undefined };
  };
  host.resolveModuleNameLiterals = (literals, containingFile, _redirect, resolveOptions) =>
    literals.map((literal) => {
      const hit = resolveModule(literal.text, containingFile, resolveOptions);
      if (!hit) return { resolvedModule: undefined };
      return {
        resolvedModule: hit.found ?? {
          resolvedFileName: hit.fileName,
          extension: EXTENSIONS.find(([e]) => hit.fileName.endsWith(e))![1],
          isExternalLibraryImport: false,
        },
      };
    });

  const program = ts.createProgram(roots, compilerOptions, host);
  return {
    program,
    relative,
    diagnostics,
    resolveModule: (spec, fileName) => {
      const hit = resolveModule(spec, fileName);
      return hit && { fileName: hit.fileName, guessed: hit.guessed };
    },
  };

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

/** Iterative: the tree may be too deep to recurse over. */
function deeperThan(root: ts.Node, limit: number): boolean {
  let level: ts.Node[] = [root];
  for (let depth = 0; level.length > 0; depth++) {
    if (depth > limit) return true;
    const next: ts.Node[] = [];
    for (const node of level) ts.forEachChild(node, (child) => void next.push(child));
    level = next;
  }
  return false;
}

function includes(raw: unknown): string[] {
  const include: unknown = (raw as { include?: unknown } | undefined)?.include;
  return Array.isArray(include) ? include.filter((i): i is string => typeof i === 'string') : [];
}
