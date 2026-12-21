// P2 spike (T-P2-01): symbols, imports and calls with the TypeScript Compiler API alone:
// no dependencies installed, no plugins; the only files read are TypeScript's own lib.*.d.ts.
//   git grep -I -z -n -e '' [<commit>] -- <paths> | node extract.ts <fixture or eval/repos.json name>
// Source arrives only on stdin (as in eval/src/gt-sample.ts); the program is built in memory.
// Symbol ids and call attribution follow eval/GT-CONVENTIONS.md. Throwaway code (P2 spike).
import { text } from 'node:stream/consumers';
import ts from 'typescript';
import repos from '../../../eval/repos.json' with { type: 'json' };
import { detectRoutes } from '../express/routes.ts';

const name = process.argv[2] ?? '';
const repo = repos.repos.find((r) => r.name === name);
const root = repo ? '' : `fixtures/${name}/`;
const scope = repo?.scope ?? 'src';
const exclude: string[] = (repo as { exclude?: string[] } | undefined)?.exclude ?? [];

// ---- corpus: `<commit>:<path>NUL<line>NUL<text>` (or `<path>NUL…` for the working tree)
const lines = new Map<string, string[]>();
for (const record of (await text(process.stdin)).split('\n')) {
  if (!record) continue;
  const [label = '', , ...rest] = record.split('\0');
  const path = repo ? label.slice(label.indexOf(':') + 1) : label;
  if (repo && !label.startsWith(`${repo.commit}:`))
    throw new Error(`Not from ${repo.commit}: ${label}`);
  if (!path.startsWith(root)) continue;
  const file = `/${path.slice(root.length)}`;
  (lines.get(file) ?? lines.set(file, []).get(file)!).push(rest.join('\0'));
}
const corpus = new Map([...lines].map(([file, text]) => [file, text.join('\n')]));
if (!corpus.size) throw new Error(`No input for ${name}`);

// The file set of readCorpus in eval/src/sample.ts, plus .tsx/.mjs/.cjs (none in the current corpus).
const analyzed = new Set(
  [...corpus.keys()].filter((file) => {
    const path = file.slice(1);
    if (!path.startsWith(`${scope}/`) || !/\.[cm]?[tj]sx?$/.test(path) || path.endsWith('.d.ts'))
      return false;
    if (/\/(node_modules|__tests__|tests?)\/|\.(test|spec)\.[^/]*$/.test(path)) return false;
    return !exclude.some((dir) => path.startsWith(`${dir}/`));
  }),
);

// ---- in-memory host
const dirs = new Set(['/']);
for (const file of corpus.keys()) {
  for (let d = file.slice(0, file.lastIndexOf('/')); d; d = d.slice(0, d.lastIndexOf('/')))
    dirs.add(d);
}
// T-P2-05 measurement only (not product behavior): with PA_DEPS set, installed dependencies
// under node_modules are read from that checkout on disk; the sandbox must allow reading it.
// Resolved once: realpath below strips this prefix, so it must already be canonical.
const deps = process.env.PA_DEPS && ts.sys.realpath!(process.env.PA_DEPS);
const onDisk = (f: string) => !!deps && `${f}/`.includes('/node_modules/');
const sys = {
  useCaseSensitiveFileNames: true,
  fileExists: (f: string) => (onDisk(f) ? ts.sys.fileExists(deps + f) : corpus.has(f)),
  readFile: (f: string) => (onDisk(f) ? ts.sys.readFile(deps + f) : corpus.get(f)),
  directoryExists: (d: string) =>
    onDisk(d) ? ts.sys.directoryExists(deps + d) : dirs.has(d.replace(/\/$/, '') || '/'),
  getDirectories: () => [],
  realpath: (f: string) => (onDisk(f) ? ts.sys.realpath!(deps + f).slice(deps!.length) : f),
  getCurrentDirectory: () => '/',
  readDirectory: () => [],
};
const dirname = (f: string) => f.slice(0, f.lastIndexOf('/')) || '/';

// Only `paths` / `baseUrl` from the nearest tsconfig; `extends` outside the corpus is ignored.
let tsconfig: string | undefined;
for (let d = `/${scope}`; !tsconfig; d = d.slice(0, d.lastIndexOf('/'))) {
  if (corpus.has(`${d}/tsconfig.json`)) tsconfig = `${d}/tsconfig.json`;
  if (!d) break;
}
const base = tsconfig
  ? ts.parseJsonConfigFileContent(
      ts.readConfigFile(tsconfig, sys.readFile).config ?? {},
      sys,
      dirname(tsconfig),
      undefined,
      tsconfig,
    ).options
  : {};
const options: ts.CompilerOptions = {
  paths: base.paths,
  baseUrl: base.baseUrl,
  pathsBasePath: base.pathsBasePath,
  allowJs: true,
  lib: ['lib.es2023.d.ts'],
  types: deps ? ['node'] : [], // PA_DEPS: Node's globals from @types/node
  noEmit: true,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  resolvePackageJsonImports: true,
  allowImportingTsExtensions: true,
  jsx: ts.JsxEmit.Preserve,
};

// Workspace packages: their package.json points at build output, which is not in the corpus.
const packages = new Map<string, string>();
for (const [file, source] of corpus) {
  if (!file.endsWith('/package.json')) continue;
  try {
    const pkgName = (JSON.parse(source) as { name?: unknown }).name;
    if (typeof pkgName === 'string') packages.set(pkgName, dirname(file));
  } catch {
    // not JSON: ignore
  }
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
  ].find(
    (f) => analyzed.has(f) || (corpus.has(f) && /\.[cm]?[tj]sx?$/.test(f) && !f.endsWith('.d.ts')),
  );

function packageImport(spec: string, from: string) {
  for (let d = dirname(from); ; d = dirname(d)) {
    const json = corpus.get(`${d === '/' ? '' : d}/package.json`);
    let imports: Record<string, unknown> | undefined;
    try {
      imports = json
        ? (JSON.parse(json) as { imports?: Record<string, unknown> }).imports
        : undefined;
    } catch {
      imports = undefined; // malformed package.json: no import map
    }
    if (imports) {
      for (const [key, value] of Object.entries(imports)) {
        const target =
          typeof value === 'string'
            ? value
            : ['import', 'default', 'node']
                .map((c) => (value as Record<string, unknown>)[c])
                .find((v) => typeof v === 'string');
        if (typeof target !== 'string') continue;
        const star = key.indexOf('*');
        const hit =
          star < 0
            ? key === spec
            : spec.startsWith(key.slice(0, star)) && spec.endsWith(key.slice(star + 1));
        if (hit) {
          const part = star < 0 ? '' : spec.slice(star, spec.length - (key.length - star - 1));
          return source(`${d === '/' ? '' : d}/${target.replace('*', part).replace(/^\.\//, '')}`);
        }
      }
      return undefined;
    }
    if (d === '/') return undefined;
  }
}

function resolve(spec: string, from: string): string | undefined {
  const found = ts.resolveModuleName(spec, from, options, sys).resolvedModule?.resolvedFileName;
  if (found && corpus.has(found) && !found.endsWith('.d.ts')) return found;
  if (found && onDisk(found)) return found; // PA_DEPS: an installed package's types
  if (spec.startsWith('#')) return packageImport(spec, from);
  const pkg = [...packages.keys()]
    .filter((p) => spec === p || spec.startsWith(`${p}/`))
    .sort((a, b) => b.length - a.length)[0];
  if (!pkg) return undefined;
  const dir = packages.get(pkg)!;
  const sub = spec.slice(pkg.length + 1);
  return sub
    ? (source(`${dir}/src/${sub}`) ?? source(`${dir}/${sub}`))
    : (source(`${dir}/src/index`) ?? source(`${dir}/index`));
}

const libDir = dirname(ts.getDefaultLibFilePath(options));
const host: ts.CompilerHost = {
  ...sys,
  useCaseSensitiveFileNames: () => true,
  fileExists: (f) => (f.startsWith(libDir) ? ts.sys.fileExists(f) : sys.fileExists(f)),
  // Built-in types (Array, Promise, …) come from the installed TypeScript package, never from the corpus.
  getSourceFile: (f, language) => {
    const t = f.startsWith(libDir) ? ts.sys.readFile(f) : sys.readFile(f);
    return t === undefined ? undefined : ts.createSourceFile(f, t, language, true);
  },
  getDefaultLibFileName: (o) => ts.getDefaultLibFilePath(o),
  getDefaultLibLocation: () => libDir,
  writeFile: () => {},
  getCanonicalFileName: (f) => f,
  getNewLine: () => '\n',
  resolveModuleNameLiterals: (literals, from) =>
    literals.map((literal) => {
      const file = resolve(literal.text, from);
      return {
        resolvedModule: file
          ? {
              resolvedFileName: file,
              extension: ts.extensionFromPath(file),
              isExternalLibraryImport: false,
            }
          : undefined,
      };
    }),
};
const program = ts.createProgram([...analyzed], options, host);
const checker = program.getTypeChecker();
if (deps) {
  const n = program.getSourceFiles().filter((f) => f.fileName.includes('/node_modules/')).length;
  console.error(`PA_DEPS: ${n} declaration files from node_modules`);
}
const files = program.getSourceFiles().filter((sf) => analyzed.has(sf.fileName));

// ---- symbols
interface Sym {
  id: string;
  file: string;
  start: number;
  end: number;
}
const symbols: Sym[] = [];
const idOf = new Map<ts.Node, string>();
const seen = new Set<string>();
/** Classes and top-level object literals with a declared contract (implements / annotation / satisfies). */
const implementers: { members: readonly ts.Node[]; contracts: ts.Node[] }[] = [];
// shortcut: any receiver's .get/.use/… counts as Express (`cache.get(k, () => …)` too); T-P2-02 checks the receiver.
const ROUTE = /^(get|post|put|delete|patch|all|use|options|head)$/;

const unwrap = (e: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(e) ||
  ts.isAsExpression(e) ||
  ts.isSatisfiesExpression(e) ||
  ts.isNonNullExpression(e)
    ? unwrap(e.expression)
    : e;
const isFn = (e: ts.Node | undefined): e is ts.ArrowFunction | ts.FunctionExpression =>
  !!e && (ts.isArrowFunction(e) || ts.isFunctionExpression(e));
const memberName = (n: ts.Node): string | undefined => {
  const nm = (n as { name?: ts.Node }).name;
  return nm && (ts.isIdentifier(nm) || ts.isStringLiteral(nm) || ts.isPrivateIdentifier(nm))
    ? nm.text
    : undefined;
};
function returnsOf(fn: ts.SignatureDeclaration): ts.Expression[] {
  if (ts.isArrowFunction(fn) && !ts.isBlock(fn.body)) return [unwrap(fn.body)];
  const out: ts.Expression[] = [];
  const walk = (n: ts.Node) => {
    if (ts.isReturnStatement(n) && n.expression) out.push(unwrap(n.expression));
    if (!ts.isFunctionLike(n)) ts.forEachChild(n, walk);
  };
  const body = (fn as { body?: ts.Node }).body;
  if (body) ts.forEachChild(body, walk);
  return out;
}
// shortcut: "route handler / middleware" is guessed from Express-like call names and (req, …) parameters; T-P2-02 replaces it.
const middlewareLike = (fn: ts.SignatureDeclaration): boolean =>
  (fn.parameters.length >= 2 && /^_?req(uest)?$/i.test(fn.parameters[0]!.name.getText())) ||
  returnsOf(fn).some((r) => isFn(r) && middlewareLike(r));

for (const sf of files) {
  const file = sf.fileName.slice(1);
  const line = (pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;
  const used = new Map<string, number>();
  const q = (owner: string | undefined, n: string) => (owner ? `${owner}.${n}` : n);
  const add = (n: string, range: ts.Node, ...nodes: ts.Node[]) => {
    const id = `sym:${file}#${n}`;
    // One node per id: a getter/setter pair or overloaded signatures share it.
    if (!seen.has(id))
      symbols.push({ id, file, start: line(range.getStart(sf)), end: line(range.end) });
    seen.add(id);
    for (const node of nodes) idOf.set(node, id);
    return n;
  };
  const anonymous = (owner: string | undefined, fn: ts.Node) => {
    const at = line(fn.getStart(sf));
    const k = (used.get(`${at}`) ?? 0) + 1;
    used.set(`${at}`, k);
    return q(owner, `<anonymous>@${at}${k > 1 ? `.${k}` : ''}`);
  };
  const visitFn = (fn: ts.Node, owner: string | undefined) =>
    ts.forEachChild(fn, (c) => visit(c, owner));
  const objectMembers = (obj: ts.ObjectLiteralExpression, base: string) => {
    for (const p of obj.properties) {
      const mn = memberName(p);
      if (ts.isMethodDeclaration(p) && p.body && mn) visitFn(p, add(q(base, mn), p, p));
      else if (ts.isPropertyAssignment(p) && mn && isFn(unwrap(p.initializer))) {
        const fn = unwrap(p.initializer);
        visitFn(fn, add(q(base, mn), p, p, fn));
      } else visit(p, undefined);
    }
  };
  const classMembers = (node: ts.ClassLikeDeclaration, cn: string) => {
    const contracts = node.heritageClauses?.flatMap((h) => h.types) ?? [];
    if (contracts.length) implementers.push({ members: node.members, contracts });
    for (const m of node.members) {
      const mn = ts.isConstructorDeclaration(m) ? 'constructor' : memberName(m);
      const init = ts.isPropertyDeclaration(m) && m.initializer ? unwrap(m.initializer) : undefined;
      if (
        mn &&
        (ts.isConstructorDeclaration(m) || ts.isMethodDeclaration(m) || ts.isAccessor(m)) &&
        m.body
      ) {
        visitFn(m, add(q(cn, mn), m, m));
      } else if (mn && isFn(init)) visitFn(init, add(q(cn, mn), m, m, init));
      else visit(m, undefined);
    }
  };
  const isDefault = (n: ts.Node) =>
    ts.canHaveModifiers(n) &&
    !!ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);

  function visit(node: ts.Node, owner: string | undefined): void {
    if (ts.isFunctionDeclaration(node)) {
      const n = node.name ? q(owner, node.name.text) : isDefault(node) ? 'default' : undefined;
      if (n && node.body) visitFn(node, add(n, node, node));
      return;
    }
    if (ts.isClassDeclaration(node)) {
      const cn = node.name ? q(owner, node.name.text) : isDefault(node) ? 'default' : undefined;
      if (!cn) return visitFn(node, owner);
      add(cn, node, node);
      return classMembers(node, cn);
    }
    if (ts.isInterfaceDeclaration(node)) {
      add(node.name.text, node, node);
      for (const m of node.members) {
        const mn = memberName(m);
        if (mn && (ts.isMethodSignature(m) || ts.isPropertySignature(m)))
          add(q(node.name.text, mn), m, m);
      }
      return;
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const statement = node.parent.parent;
      const range =
        ts.isVariableStatement(statement) && statement.declarationList.declarations.length === 1
          ? statement
          : node;
      const init = node.initializer && unwrap(node.initializer);
      const top = ts.isSourceFile(statement.parent);
      if (isFn(init)) return visitFn(init, add(q(owner, node.name.text), range, node, init));
      if (!top) return visitFn(node, owner);
      add(node.name.text, range, node);
      const contract =
        node.type ??
        (node.initializer && ts.isSatisfiesExpression(node.initializer)
          ? node.initializer.type
          : undefined);
      if (init && ts.isObjectLiteralExpression(init)) {
        if (contract) implementers.push({ members: init.properties, contracts: [contract] });
        return objectMembers(init, node.name.text);
      }
      return visitFn(node, owner);
    }
    if (ts.isExportAssignment(node)) {
      const e = unwrap(node.expression);
      if (isFn(e)) return visitFn(e, add('default', node, node, e));
      if (ts.isObjectLiteralExpression(e)) {
        add('default', node, node);
        if (ts.isSatisfiesExpression(node.expression))
          implementers.push({ members: e.properties, contracts: [node.expression.type] });
        return objectMembers(e, 'default');
      }
      if (ts.isClassExpression(e)) {
        add('default', node, node, e);
        return classMembers(e, 'default');
      }
      return visitFn(node, owner);
    }
    if (isFn(node)) {
      const p = node.parent;
      // A wrapped handler (`asyncHandler(fn)`) counts as the handler itself.
      const routeCall = (c: ts.Node, arg: ts.Node): boolean =>
        ts.isCallExpression(c) &&
        c.arguments.includes(arg as ts.Expression) &&
        ((ts.isPropertyAccessExpression(c.expression) && ROUTE.test(c.expression.name.text)) ||
          (ts.isIdentifier(c.expression) && routeCall(c.parent, c)));
      const routeArg = routeCall(p, node);
      const returned =
        !!owner &&
        (ts.isReturnStatement(p) || (ts.isArrowFunction(p) && p.body === node)) &&
        middlewareLike(node);
      // Named function expressions are symbols only inside a function (GT-CONVENTIONS).
      const n =
        ts.isFunctionExpression(node) && node.name && owner
          ? q(owner, node.name.text)
          : routeArg || returned
            ? anonymous(owner, node)
            : undefined;
      return visitFn(node, n ? add(n, node, node) : owner);
    }
    visitFn(node, owner);
  }
  ts.forEachChild(sf, (c) => visit(c, undefined));
}

// ---- call targets
const inScope = (d: ts.Node) => analyzed.has(d.getSourceFile().fileName);
const hasAbstract = (d: ts.Node) =>
  ts.canHaveModifiers(d) &&
  !!ts.getModifiers(d)?.some((m) => m.kind === ts.SyntaxKind.AbstractKeyword);

function implementations(decl: ts.Declaration): string[] {
  const member = memberName(decl);
  const out: string[] = [];
  for (const { members, contracts } of implementers) {
    const own = members.find((m) => memberName(m) === member && idOf.has(m));
    if (!own) continue;
    const declares = contracts.some((c) => {
      const type = ts.isExpressionWithTypeArguments(c)
        ? checker.getTypeAtLocation(c)
        : checker.getTypeFromTypeNode(c as ts.TypeNode);
      return !!type.getProperty(member!)?.declarations?.includes(decl);
    });
    if (declares) out.push(idOf.get(own)!);
  }
  return out;
}

/** `const can = allow(…)` where `allow` has a single `return <function literal>`. */
function factoryProduct(decl: ts.VariableDeclaration): string | undefined {
  if (decl.type?.kind === ts.SyntaxKind.AnyKeyword || !decl.initializer) return undefined;
  const init = unwrap(decl.initializer);
  if (!ts.isCallExpression(init)) return undefined;
  const callee = ts.isPropertyAccessExpression(init.expression)
    ? init.expression.name
    : init.expression;
  let sym = checker.getSymbolAtLocation(callee);
  if (sym && sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
  const d = sym?.declarations?.find(inScope);
  const fn = d && (ts.isVariableDeclaration(d) && d.initializer ? unwrap(d.initializer) : d);
  if (!fn || !ts.isFunctionLike(fn)) return undefined;
  const returns = returnsOf(fn);
  return returns.length === 1 && isFn(returns[0]) ? idOf.get(returns[0]) : undefined;
}

function targets(
  call: ts.CallExpression | ts.NewExpression,
  callee: ts.Node,
): [string, 'confirmed' | 'inferred'][] {
  if (callee.kind === ts.SyntaxKind.SuperKeyword) {
    let cls: ts.Node = call;
    while (!ts.isClassLike(cls)) cls = cls.parent;
    const base = cls.heritageClauses?.find((h) => h.token === ts.SyntaxKind.ExtendsKeyword)
      ?.types[0];
    callee = base?.expression ?? callee;
  }
  let sym = checker.getSymbolAtLocation(callee);
  if (!sym) return [];
  if (sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
  const out: [string, 'confirmed' | 'inferred'][] = [];
  for (const d of sym.declarations ?? []) {
    if (!inScope(d)) continue;
    if (ts.isClassDeclaration(d) || ts.isClassExpression(d)) {
      if (ts.isNewExpression(call) || callee !== (call.expression as ts.Node)) {
        const ctor = d.members.find((m) => ts.isConstructorDeclaration(m) && m.body);
        const id = idOf.get(ctor ?? d);
        if (id) out.push([id, 'confirmed']);
      }
    } else if (
      ts.isMethodSignature(d) ||
      ts.isPropertySignature(d) ||
      (ts.isMethodDeclaration(d) && hasAbstract(d))
    ) {
      for (const id of implementations(d)) out.push([id, 'inferred']);
    } else if (ts.isVariableDeclaration(d) && !isFn(d.initializer && unwrap(d.initializer))) {
      const id = factoryProduct(d);
      if (id) out.push([id, 'confirmed']);
    } else if (!(ts.isFunctionDeclaration(d) && !d.body)) {
      const id = idOf.get(d);
      if (id) out.push([id, 'confirmed']);
    }
  }
  return out;
}

// ---- calls and imports
interface Edge {
  kind: string;
  from: string;
  to: string;
  confidence: string;
  evidence?: { location: { file: string; startLine: number; startCol: number } }[];
}
const edges = new Map<string, Edge>();
const loads = (c: ts.CallExpression) =>
  (c.expression.kind === ts.SyntaxKind.ImportKeyword ||
    (ts.isIdentifier(c.expression) && c.expression.text === 'require')) &&
  !!c.arguments[0] &&
  ts.isStringLiteralLike(c.arguments[0]);

for (const sf of files) {
  const file = sf.fileName.slice(1);
  const owner = (n: ts.Node) => {
    for (let p = n.parent; p; p = p.parent)
      if (ts.isFunctionLike(p) && idOf.has(p)) return idOf.get(p)!;
    return `sym:${file}#<module>`;
  };
  const importsFrom = (spec: ts.Expression | undefined) => {
    if (!spec || !ts.isStringLiteralLike(spec)) return;
    const to = resolve(spec.text, sf.fileName);
    if (to && analyzed.has(to)) {
      const key = `imports ${file} ${to}`;
      edges.set(key, {
        kind: 'imports',
        from: `file:${file}`,
        to: `file:${to.slice(1)}`,
        confidence: 'confirmed',
      });
    }
  };
  const walk = (n: ts.Node): void => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) importsFrom(n.moduleSpecifier);
    if (ts.isExternalModuleReference(n)) importsFrom(n.expression);
    if (ts.isCallExpression(n) && loads(n)) importsFrom(n.arguments[0]);
    else if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      const e = unwrap(n.expression);
      const callee = ts.isPropertyAccessExpression(e) ? e.name : e;
      const site = isFn(e) ? e : callee;
      const found: [string, string][] =
        isFn(e) && idOf.has(e)
          ? [[idOf.get(e)!, 'confirmed']]
          : ts.isIdentifier(callee) ||
              ts.isPrivateIdentifier(callee) ||
              callee.kind === ts.SyntaxKind.SuperKeyword
            ? targets(n, callee)
            : [];
      const { line, character } = sf.getLineAndCharacterOfPosition(site.getStart(sf));
      const from = owner(n);
      // T-P2-05 measurement: call sites whose callee has type any (shown as unknown by the product).
      if (
        process.env.PA_LIST &&
        !found.length &&
        checker.getTypeAtLocation(e).flags & ts.TypeFlags.Any
      )
        console.error(
          `ANY ${file}:${line + 1}:${character + 1} ${e.getText().replace(/\s+/g, ' ').slice(0, 80)}`,
        );
      for (const [to, confidence] of found) {
        const key = `calls ${from} ${to} ${confidence}`;
        const edge =
          edges.get(key) ??
          edges.set(key, { kind: 'calls', from, to, confidence, evidence: [] }).get(key)!;
        edge.evidence!.push({ location: { file, startLine: line + 1, startCol: character + 1 } });
      }
    }
    ts.forEachChild(n, walk);
  };
  walk(sf);
}

const nodes = symbols.map(({ id, file, start, end }) => ({
  id,
  kind: 'symbol',
  location: { file, startLine: start, endLine: end },
}));
const routes = detectRoutes({ checker, files, idOf, inScope, unwrap, returnsOf });
console.log(
  JSON.stringify({
    nodes: [...nodes, ...routes.nodes],
    edges: [...edges.values(), ...routes.edges],
  }),
);
