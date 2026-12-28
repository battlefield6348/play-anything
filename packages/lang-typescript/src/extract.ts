// Symbols, imports and calls from a TypeScript Program (repository-analysis.md §3), ported from
// the P2 spike (spikes/p2/ts-extract/extract.ts). Ids and call attribution follow eval/GT-CONVENTIONS.md.
import { createHash } from 'node:crypto';
import ts from 'typescript';
import type {
  Confidence,
  Diagnostic,
  Edge,
  Evidence,
  Location,
  SymbolNode,
  FileNode,
} from '@play-anything/model';
import type { RepoProgram } from './program.js';

export const ANALYZER_ID = 'ts-compiler';
/** The analyzer's version is the TypeScript compiler's. */
export const ANALYZER_VERSION = ts.version;

export interface Extracted {
  nodes: (FileNode | SymbolNode)[];
  edges: Edge[];
  diagnostics: Diagnostic[];
}

type SymbolKind = SymbolNode['symbolKind'];

const unwrap = (e: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(e) ||
  ts.isAsExpression(e) ||
  ts.isSatisfiesExpression(e) ||
  ts.isNonNullExpression(e)
    ? unwrap(e.expression)
    : e;
const isFn = (e: ts.Node | undefined): e is ts.ArrowFunction | ts.FunctionExpression =>
  !!e && (ts.isArrowFunction(e) || ts.isFunctionExpression(e));
/** Names go into ids; a name over 200 characters (security-design §4 rule 4) is cut and hashed. */
const cap = (name: string) =>
  name.length <= 200
    ? name
    : `${name.slice(0, 180)}~${createHash('sha256').update(name).digest('hex').slice(0, 16)}`;
const memberName = (n: ts.Node): string | undefined => {
  const nm = (n as { name?: ts.Node }).name;
  return nm && (ts.isIdentifier(nm) || ts.isStringLiteral(nm) || ts.isPrivateIdentifier(nm))
    ? cap(nm.text)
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
// shortcut: any receiver's .get/.use/… counts as Express; T-P4-01 checks the receiver.
const ROUTE = /^(get|post|put|delete|patch|all|use|options|head)$/;
// shortcut: "route handler / middleware" is guessed from (req, …) parameters; T-P4-01 replaces it.
const middlewareLike = (fn: ts.SignatureDeclaration): boolean =>
  (fn.parameters.length >= 2 && /^_?req(uest)?$/i.test(fn.parameters[0]!.name.getText())) ||
  returnsOf(fn).some((r) => isFn(r) && middlewareLike(r));

/**
 * A wrapper's returned function (`asyncHandler(fn)` returning `(req, res, next) => fn(req, res, next)`)
 * is not a symbol (GT-CONVENTIONS); a factory's is, even when it calls a predicate parameter with
 * `req`. shortcut: decided from the declaration (the returned function hands all its parameters,
 * in order, to a parameter of `outer`); T-P4-01 decides it at the call site.
 */
function forwardsToParameter(fn: ts.SignatureDeclaration, outer: ts.Node): boolean {
  const own = fn.parameters.map((p) => (ts.isIdentifier(p.name) ? p.name.text : undefined));
  if (!own.length || own.includes(undefined) || !ts.isFunctionLike(outer)) return false;
  const params = new Set(
    outer.parameters.flatMap((p) => (ts.isIdentifier(p.name) ? [p.name.text] : [])),
  );
  const same = (args: readonly ts.Expression[]) =>
    args.length === own.length && args.every((a, i) => ts.isIdentifier(a) && a.text === own[i]);
  const forwards = (c: ts.CallExpression): boolean => {
    const e = c.expression;
    if (ts.isIdentifier(e)) return params.has(e.text) && same(c.arguments);
    // fn.call(this, req, res, next) / fn.apply(this, arguments)
    if (!ts.isPropertyAccessExpression(e) || !ts.isIdentifier(e.expression)) return false;
    if (!params.has(e.expression.text)) return false;
    if (e.name.text === 'call') return same(c.arguments.slice(1));
    const list = c.arguments[1];
    return (
      e.name.text === 'apply' &&
      !!list &&
      ((ts.isIdentifier(list) && list.text === 'arguments') ||
        (ts.isArrayLiteralExpression(list) && same(list.elements)))
    );
  };
  let found = false;
  const walk = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && forwards(n)) found = true;
    if (!found && !ts.isFunctionLike(n)) ts.forEachChild(n, walk);
  };
  const body = (fn as { body?: ts.Node }).body;
  if (body) walk(body);
  return found;
}

const edgeId = (key: string) =>
  `edge:${createHash('sha256').update(key).digest('hex').slice(0, 20)}`;

/** Extracts file and symbol nodes with contains, imports and calls edges for `files`. */
export function extract(
  { program, relative, resolveModule }: RepoProgram,
  files: readonly string[],
): Extracted {
  const checker = program.getTypeChecker();
  const wanted = new Set(files.filter((f) => !f.endsWith('.d.ts')));
  const sources = program
    .getSourceFiles()
    .filter((sf) => wanted.has(relative(sf.fileName) ?? ''))
    .sort((a, b) => (a.fileName < b.fileName ? -1 : 1));
  // Not `wanted`: a file the program left out (nested too deeply) has no node for an edge to reach.
  const analyzed = new Set(sources.map((sf) => relative(sf.fileName)!));
  const inScope = (d: ts.Node) => analyzed.has(relative(d.getSourceFile().fileName) ?? '');

  const location = (sf: ts.SourceFile, node: ts.Node, start = node.getStart(sf)): Location => {
    const s = sf.getLineAndCharacterOfPosition(start);
    const e = sf.getLineAndCharacterOfPosition(node.end);
    return {
      file: relative(sf.fileName)!,
      startLine: s.line + 1,
      startCol: s.character + 1,
      endLine: e.line + 1,
      endCol: e.character + 1,
    };
  };
  const evidence = (type: Evidence['type'], loc: Location): Evidence => ({
    type,
    location: loc,
    analyzer: ANALYZER_ID,
  });

  const nodes: (FileNode | SymbolNode)[] = [];
  const edges = new Map<string, Edge>();
  const diagnostics: Diagnostic[] = [];
  const addEdge = (
    kind: Edge['kind'],
    from: string,
    to: string,
    confidence: Confidence,
    ev: Evidence,
  ) => {
    // A confirmed and an inferred call between the same symbols stay two edges, so each call
    // site keeps its own confidence.
    const key = `${kind}\0${from}\0${to}\0${confidence}`;
    const edge = edges.get(key);
    if (edge) edge.evidence.push(ev);
    else edges.set(key, { id: edgeId(key), kind, from, to, confidence, evidence: [ev] });
  };

  // ---- symbols
  const idOf = new Map<ts.Node, string>();
  const seen = new Set<string>();
  const kindOf = new Map<string, SymbolKind>();
  /** Classes and top-level object literals with a declared contract (implements / annotation / satisfies). */
  const implementers: { members: readonly ts.Node[]; contracts: ts.Node[] }[] = [];

  for (const sf of sources) {
    const file = relative(sf.fileName)!;
    const fileId = `file:${file}`;
    nodes.push({
      id: fileId,
      kind: 'file',
      name: file.slice(file.lastIndexOf('/') + 1),
      confidence: 'confirmed',
      evidence: [evidence('syntax', location(sf, sf, 0))],
    });
    const line = (pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;
    const used = new Map<number, number>();
    const q = (owner: string | undefined, n: string) => (owner ? `${owner}.${n}` : n);
    const add = (
      n: string,
      symbolKind: SymbolKind,
      range: ts.Node,
      parent: string | undefined,
      ...decls: ts.Node[]
    ) => {
      const id = `sym:${file}#${n}`;
      // One node per id: a getter/setter pair or overloaded signatures share it.
      if (!seen.has(id)) {
        seen.add(id);
        kindOf.set(id, symbolKind);
        const loc = location(sf, range);
        nodes.push({
          id,
          kind: 'symbol',
          name: n.slice(n.lastIndexOf('.') + 1),
          symbolKind,
          ...(n.includes('<anonymous>') ? { stableId: false } : {}),
          location: loc,
          confidence: 'confirmed',
          evidence: [evidence('syntax', loc)],
        });
        addEdge('contains', parent ?? fileId, id, 'confirmed', evidence('syntax', loc));
      }
      for (const d of decls) idOf.set(d, id);
      return n;
    };
    // Members are contained by their class; everything else by the file (the IR allows only class→method).
    const anonymous = (owner: string | undefined, fn: ts.Node) => {
      const at = line(fn.getStart(sf));
      const k = (used.get(at) ?? 0) + 1;
      used.set(at, k);
      return q(owner, `<anonymous>@${at}${k > 1 ? `.${k}` : ''}`);
    };
    const visitFn = (fn: ts.Node, owner: string | undefined) =>
      ts.forEachChild(fn, (c) => visit(c, owner));
    const objectMembers = (obj: ts.ObjectLiteralExpression, base: string) => {
      for (const p of obj.properties) {
        const mn = memberName(p);
        if (ts.isMethodDeclaration(p) && p.body && mn)
          visitFn(p, add(q(base, mn), 'method', p, undefined, p));
        else if (ts.isPropertyAssignment(p) && mn && isFn(unwrap(p.initializer))) {
          const fn = unwrap(p.initializer);
          visitFn(fn, add(q(base, mn), 'method', p, undefined, p, fn));
        } else visit(p, undefined);
      }
    };
    const classMembers = (node: ts.ClassLikeDeclaration, cn: string) => {
      // A class merged with an earlier interface or function keeps that node; its members then
      // belong to the file, since only a class may contain a method.
      const classId = kindOf.get(`sym:${file}#${cn}`) === 'class' ? `sym:${file}#${cn}` : undefined;
      const contracts = node.heritageClauses?.flatMap((h) => h.types) ?? [];
      if (contracts.length) implementers.push({ members: node.members, contracts });
      for (const m of node.members) {
        const mn = ts.isConstructorDeclaration(m) ? 'constructor' : memberName(m);
        const init =
          ts.isPropertyDeclaration(m) && m.initializer ? unwrap(m.initializer) : undefined;
        if (
          mn &&
          (ts.isConstructorDeclaration(m) || ts.isMethodDeclaration(m) || ts.isAccessor(m)) &&
          m.body
        ) {
          visitFn(m, add(q(cn, mn), 'method', m, classId, m));
        } else if (mn && isFn(init)) visitFn(init, add(q(cn, mn), 'method', m, classId, m, init));
        else visit(m, undefined);
      }
    };
    const enclosing = (n: ts.Node): ts.Node => {
      let p = n.parent;
      while (!ts.isFunctionLike(p) && !ts.isSourceFile(p)) p = p.parent;
      return p;
    };
    const isDefault = (n: ts.Node) =>
      ts.canHaveModifiers(n) &&
      !!ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);

    // shortcut: namespace bodies are not owners, so `N.C` and `M.C` share the id `C`, as in the
    // spike; give namespaces an owner segment when a GT repository uses them.
    function visit(node: ts.Node, owner: string | undefined): void {
      if (ts.isFunctionDeclaration(node)) {
        const n = node.name
          ? q(owner, cap(node.name.text))
          : isDefault(node)
            ? 'default'
            : undefined;
        if (n && node.body) visitFn(node, add(n, 'function', node, undefined, node));
        return;
      }
      if (ts.isClassDeclaration(node)) {
        const cn = node.name
          ? q(owner, cap(node.name.text))
          : isDefault(node)
            ? 'default'
            : undefined;
        if (!cn) return visitFn(node, owner);
        add(cn, 'class', node, undefined, node);
        return classMembers(node, cn);
      }
      if (ts.isInterfaceDeclaration(node)) {
        add(cap(node.name.text), 'interface', node, undefined, node);
        for (const m of node.members) {
          const mn = memberName(m);
          // Interface members are contained by the file: the IR allows symbol→symbol only class→method.
          // Methods only (GT-CONVENTIONS): a data property is not a symbol. shortcut: a property
          // typed by a function alias (`handler: Handler`) is not a method; settle it in GT-CONVENTIONS.
          const method =
            ts.isMethodSignature(m) ||
            (ts.isPropertySignature(m) && !!m.type && ts.isFunctionTypeNode(m.type));
          if (mn && method) add(q(cap(node.name.text), mn), 'method', m, undefined, m);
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
        // `for (const x of …)` at the top level is a loop variable, not a module variable.
        const top = ts.isVariableStatement(statement) && ts.isSourceFile(statement.parent);
        if (isFn(init))
          return visitFn(
            init,
            add(q(owner, cap(node.name.text)), 'function', range, undefined, node, init),
          );
        if (!top) return visitFn(node, owner);
        add(cap(node.name.text), 'variable', range, undefined, node);
        const contract =
          node.type ??
          (node.initializer && ts.isSatisfiesExpression(node.initializer)
            ? node.initializer.type
            : undefined);
        if (init && ts.isObjectLiteralExpression(init)) {
          if (contract) implementers.push({ members: init.properties, contracts: [contract] });
          return objectMembers(init, cap(node.name.text));
        }
        return visitFn(node, owner);
      }
      if (ts.isExportAssignment(node)) {
        const e = unwrap(node.expression);
        if (isFn(e)) return visitFn(e, add('default', 'function', node, undefined, node, e));
        if (ts.isObjectLiteralExpression(e)) {
          add('default', 'variable', node, undefined, node);
          if (ts.isSatisfiesExpression(node.expression))
            implementers.push({ members: e.properties, contracts: [node.expression.type] });
          return objectMembers(e, 'default');
        }
        if (ts.isClassExpression(e)) {
          add('default', 'class', node, undefined, node, e);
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
          middlewareLike(node) &&
          !forwardsToParameter(node, enclosing(node));
        // Named function expressions are symbols only inside a function (GT-CONVENTIONS).
        const n =
          ts.isFunctionExpression(node) && node.name && owner
            ? q(owner, cap(node.name.text))
            : routeArg || returned
              ? anonymous(owner, node)
              : undefined;
        return visitFn(node, n ? add(n, 'function', node, undefined, node) : owner);
      }
      visitFn(node, owner);
    }
    ts.forEachChild(sf, (c) => visit(c, undefined));
  }

  // ---- call targets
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
    depth = 0,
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
        const init = d.initializer && unwrap(d.initializer);
        // `const g = load; g()` calls load (P2 debt); `let` may be reassigned, so it is not followed.
        const alias =
          init &&
          ts.isVariableDeclarationList(d.parent) &&
          d.parent.flags & ts.NodeFlags.Const &&
          !d.type &&
          (ts.isIdentifier(init) || ts.isPropertyAccessExpression(init))
            ? ts.isPropertyAccessExpression(init)
              ? init.name
              : init
            : undefined;
        if (alias && depth < 8) out.push(...targets(call, alias, depth + 1));
        else {
          const id = factoryProduct(d);
          if (id) out.push([id, 'confirmed']);
        }
      } else if (!(ts.isFunctionDeclaration(d) && !d.body)) {
        const id = idOf.get(d);
        if (id) out.push([id, 'confirmed']);
      }
    }
    return out;
  }

  // ---- calls and imports
  const tooDeep = new Set<string>();
  // shortcut: after an overflow the checker may give no type for the same declarations elsewhere, so
  // the graph is marked partial; rebuild the program if real repositories hit this.
  /** The checker recurses across declarations (`const a1 = a0; const a2 = a1; …`), which no syntax limit bounds. */
  const safeTargets = (
    call: ts.CallExpression | ts.NewExpression,
    callee: ts.Node,
    at: Location,
  ) => {
    try {
      return targets(call, callee);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      if (!tooDeep.has(at.file)) {
        tooDeep.add(at.file);
        diagnostics.push({
          code: 'types-too-deep',
          severity: 'warning',
          message:
            'Some calls are missing, here and in files that use the same declarations: types nested too deeply',
          location: at,
        });
      }
      return [];
    }
  };
  const loads = (c: ts.CallExpression) =>
    (c.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(c.expression) && c.expression.text === 'require')) &&
    !!c.arguments[0] &&
    ts.isStringLiteralLike(c.arguments[0]);

  for (const sf of sources) {
    const file = relative(sf.fileName)!;
    const fileId = `file:${file}`;
    const owner = (n: ts.Node) => {
      for (let p = n.parent; p; p = p.parent)
        if (ts.isFunctionLike(p) && idOf.has(p)) return idOf.get(p)!;
      return fileId;
    };
    const importsFrom = (spec: ts.Expression | undefined, at: ts.Node) => {
      if (!spec || !ts.isStringLiteralLike(spec)) return;
      // Resolved by path, as the program did: `require` in a .ts file is not an import to the checker.
      const hit = resolveModule(spec.text, sf.fileName);
      const path = hit && relative(hit.fileName);
      if (path && analyzed.has(path)) {
        // Found only by the workspace / import-map fallback: inferred (P2-report §13).
        const guess = hit.guessed;
        addEdge(
          'imports',
          fileId,
          `file:${path}`,
          guess ? 'inferred' : 'confirmed',
          evidence(guess ? 'heuristic' : 'semantic', location(sf, at)),
        );
      }
    };
    const walk = (n: ts.Node): void => {
      if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) importsFrom(n.moduleSpecifier, n);
      if (ts.isExternalModuleReference(n)) importsFrom(n.expression, n);
      if (ts.isCallExpression(n) && loads(n)) importsFrom(n.arguments[0], n);
      else if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
        const e = unwrap(n.expression);
        const callee = ts.isPropertyAccessExpression(e) ? e.name : e;
        const loc = location(sf, isFn(e) ? e : callee);
        const found: [string, 'confirmed' | 'inferred'][] =
          isFn(e) && idOf.has(e)
            ? [[idOf.get(e)!, 'confirmed']]
            : ts.isIdentifier(callee) ||
                ts.isPrivateIdentifier(callee) ||
                callee.kind === ts.SyntaxKind.SuperKeyword
              ? safeTargets(n, callee, loc)
              : [];
        const from = owner(n);
        for (const [to, confidence] of found) {
          // Inferred targets are candidates from declared implementations: heuristic evidence.
          addEdge(
            'calls',
            from,
            to,
            confidence,
            evidence(confidence === 'inferred' ? 'heuristic' : 'semantic', loc),
          );
        }
      }
      ts.forEachChild(n, walk);
    };
    walk(sf);
  }

  return { nodes, edges: [...edges.values()], diagnostics };
}
