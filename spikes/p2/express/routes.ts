// P2 spike (T-P2-02): Express routes and middleware, by "running" the app setup code abstractly.
// Values tracked: app/router instances from `express()` / `express.Router()` / `Router()`, and
// `.route(path)` builders. Repo functions are entered when they receive or create an instance,
// in source order, so registration order follows execution order. Branches are all taken.
// Middleware lists follow Express dispatch (eval/GT-CONVENTIONS.md, Entrypoints). Throwaway code.
import ts from 'typescript';

export interface Context {
  checker: ts.TypeChecker;
  files: readonly ts.SourceFile[];
  idOf: ReadonlyMap<ts.Node, string>;
  inScope: (n: ts.Node) => boolean;
  unwrap: (e: ts.Expression) => ts.Expression;
  returnsOf: (fn: ts.SignatureDeclaration) => ts.Expression[];
}

interface Instance {
  kind: 'app' | 'router';
  layers: Layer[];
  mounted: boolean;
}
type Item = { fn: ts.SignatureDeclaration } | { inst: Instance };
type Layer =
  | { kind: 'use'; path: string; items: Item[] }
  | { kind: 'route'; method: string; path: string; items: Item[] };
interface Builder {
  route: Instance;
  path: string;
}
interface Fn {
  fn: ts.SignatureDeclaration;
}
interface Obj {
  props: Map<string, Value>;
}
type Value = Instance | Builder | Fn | Obj | undefined;

const METHODS = /^(get|post|put|delete|patch|all|options|head)$/;
const isInstance = (v: unknown): v is Instance => !!v && typeof v === 'object' && 'layers' in v;
const isBuilder = (v: unknown): v is Builder => !!v && typeof v === 'object' && 'route' in v;
const isFnValue = (v: unknown): v is Fn => !!v && typeof v === 'object' && 'fn' in v;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && 'props' in v;
const holdsInstance = (v: Value): boolean =>
  isInstance(v) || (isObj(v) && [...v.props.values()].some(holdsInstance));

export function detectRoutes(ctx: Context) {
  const { checker, idOf, inScope, unwrap, returnsOf } = ctx;
  const symbolOf = (n: ts.Node) => {
    const s = checker.getSymbolAtLocation(n);
    return s && s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s;
  };

  /** `express`, `express.Router`, `Router` imported from 'express' ('app' | 'router'), else undefined. */
  function expressFactory(call: ts.CallExpression): 'app' | 'router' | undefined {
    const e = unwrap(call.expression);
    const fromExpress = (id: ts.Node) => {
      const decl = checker.getSymbolAtLocation(id)?.declarations?.[0];
      let n: ts.Node | undefined = decl;
      while (n && !ts.isImportDeclaration(n)) n = n.parent;
      return !!n && ts.isStringLiteral(n.moduleSpecifier) && n.moduleSpecifier.text === 'express';
    };
    if (ts.isIdentifier(e) && fromExpress(e)) return e.text === 'Router' ? 'router' : 'app';
    if (ts.isPropertyAccessExpression(e) && e.name.text === 'Router' && fromExpress(e.expression))
      return 'router';
    return undefined;
  }

  /** The repo function an expression evaluates to, following variables, factories and wrappers. */
  function functionOf(expr: ts.Expression, depth = 0): ts.SignatureDeclaration | undefined {
    if (depth > 10) return undefined;
    const e = unwrap(expr);
    if ((ts.isArrowFunction(e) || ts.isFunctionExpression(e)) && inScope(e)) return e;
    if (ts.isCallExpression(e)) {
      const callee = functionOf(e.expression, depth + 1);
      const made = callee
        ? (returnsOf(callee).find(
            (r) => (ts.isArrowFunction(r) || ts.isFunctionExpression(r)) && idOf.has(r),
          ) as ts.SignatureDeclaration | undefined)
        : undefined;
      // Wrapper (`asyncHandler(fn)`): the returned function hands its own `req` to the argument.
      // Otherwise a factory (`requireRole(isAdmin)`): the returned function is the middleware.
      for (const [i, arg] of e.arguments.entries()) {
        const wrapped = functionOf(arg, depth + 1);
        if (!wrapped || wrapped.parameters.length < 2) continue;
        if (!made || forwardsRequest(made, callee!.parameters[i])) return wrapped;
      }
      return made;
    }
    const name = ts.isPropertyAccessExpression(e) ? e.name : ts.isIdentifier(e) ? e : undefined;
    const decl = name && symbolOf(name)?.declarations?.find(inScope);
    if (!decl) return undefined;
    if (ts.isVariableDeclaration(decl) && decl.initializer)
      return functionOf(decl.initializer, depth + 1);
    if (ts.isExportAssignment(decl)) return functionOf(decl.expression, depth + 1);
    if ((ts.isFunctionDeclaration(decl) || ts.isMethodDeclaration(decl)) && decl.body) return decl;
    if (ts.isPropertyDeclaration(decl) && decl.initializer)
      return functionOf(decl.initializer, depth + 1);
    return undefined;
  }

  /** Whether `fn` calls parameter `param` with its own first parameter (`req`) as an argument. */
  function forwardsRequest(
    fn: ts.SignatureDeclaration,
    param: ts.ParameterDeclaration | undefined,
  ) {
    const req = fn.parameters[0]?.name;
    if (!param || !ts.isIdentifier(param.name) || !req || !ts.isIdentifier(req)) return false;
    const target = checker.getSymbolAtLocation(param.name);
    const reqSymbol = checker.getSymbolAtLocation(req);
    let found = false;
    const visit = (n: ts.Node): void => {
      if (
        ts.isCallExpression(n) &&
        checker.getSymbolAtLocation(unwrap(n.expression)) === target &&
        n.arguments.some((a) => checker.getSymbolAtLocation(unwrap(a)) === reqSymbol)
      )
        found = true;
      if (!found) ts.forEachChild(n, visit);
    };
    visit(fn);
    return found;
  }

  const pathText = (arg: ts.Expression) => {
    const e = unwrap(arg);
    if (ts.isStringLiteralLike(e)) return e.text;
    if (ts.isTemplateExpression(e))
      return (
        e.head.text +
        e.templateSpans.map((s) => `\${${s.expression.getText()}}${s.literal.text}`).join('')
      );
    return `\${${e.getText()}}`;
  };
  const isPath = (arg: ts.Expression) => {
    const e = unwrap(arg);
    return (
      ts.isStringLiteralLike(e) ||
      ts.isTemplateExpression(e) ||
      !!(checker.getTypeAtLocation(e).flags & ts.TypeFlags.StringLike)
    );
  };

  // ---- abstract execution
  let env = new Map<ts.Symbol, Value>();
  let exported = new Map<ts.Node, Value>(); // `export default <value>`
  let instances: Instance[] = [];
  let modulesRun = new Set<ts.SourceFile>();
  let entered = new Set<ts.Node>();
  const active = new Set<ts.Node>();
  const frames: { result: Value }[] = [];

  // Functions that create an instance somewhere in their body.
  const creators = new Set<ts.Node>();
  for (const sf of ctx.files) {
    const walk = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && expressFactory(n)) {
        for (let p = n.parent; p; p = p.parent) if (ts.isFunctionLike(p)) creators.add(p);
      }
      ts.forEachChild(n, walk);
    };
    walk(sf);
  }

  const lookup = (name: ts.Node): Value => valueOf(symbolOf(name));
  function valueOf(symbol: ts.Symbol | undefined): Value {
    const s =
      symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    if (!s) return undefined;
    if (!env.has(s)) {
      const decl = s.valueDeclaration ?? s.declarations?.[0];
      if (decl && inScope(decl) && !ts.findAncestor(decl.parent, ts.isFunctionLike))
        runModule(decl.getSourceFile());
    }
    const decl = s.valueDeclaration ?? s.declarations?.[0];
    return decl && ts.isExportAssignment(decl) ? exported.get(decl) : env.get(s);
  }

  function runModule(sf: ts.SourceFile) {
    if (modulesRun.has(sf)) return;
    modulesRun.add(sf);
    ts.forEachChild(sf, run);
  }

  function enter(fn: ts.SignatureDeclaration, args: Value[]): Value {
    if (active.has(fn) || active.size > 30) return undefined;
    active.add(fn);
    entered.add(fn);
    fn.parameters.forEach((p, i) => {
      const s = ts.isIdentifier(p.name) ? checker.getSymbolAtLocation(p.name) : undefined;
      if (s) env.set(s, args[i]);
    });
    frames.push({ result: undefined });
    const body = (fn as { body?: ts.Node }).body;
    const value = body && !ts.isBlock(body) ? run(body) : body ? (run(body), undefined) : undefined;
    const { result } = frames.pop()!;
    active.delete(fn);
    return value ?? result;
  }

  function register(target: Instance | Builder, method: string, args: readonly ts.Expression[]) {
    const items = (list: readonly ts.Expression[], values: Value[]): Item[] =>
      list.flatMap((arg, i): Item[] => {
        const e = unwrap(arg);
        if (ts.isArrayLiteralExpression(e)) return items(e.elements, e.elements.map(run));
        const v = values[i];
        if (isInstance(v)) {
          v.mounted = true;
          return [{ inst: v }];
        }
        const fn = isFnValue(v) ? v.fn : functionOf(e);
        return fn && idOf.has(fn) && fn.parameters.length !== 4 ? [{ fn }] : []; // 4 parameters: error handler
      });
    const values = args.map(run);
    if (isBuilder(target)) {
      target.route.layers.push({
        kind: 'route',
        method,
        path: target.path,
        items: items(args, values),
      });
    } else if (method === 'use') {
      // A first argument that is neither a function nor a router is a path, even when typed `any`.
      const first = args[0] && unwrap(args[0]);
      const hasPath =
        args.length > 1 &&
        (isPath(first!) ||
          (!ts.isArrayLiteralExpression(first!) &&
            !isInstance(values[0]) &&
            !isFnValue(values[0]) &&
            !functionOf(first!)));
      const path = hasPath ? pathText(args[0]!) : '/';
      target.layers.push({
        kind: 'use',
        path,
        items: items(hasPath ? args.slice(1) : args, hasPath ? values.slice(1) : values),
      });
    } else if (args.length >= 2) {
      target.layers.push({
        kind: 'route',
        method,
        path: pathText(args[0]!),
        items: items(args.slice(1), values.slice(1)),
      });
    }
  }

  function run(node: ts.Node): Value {
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return { fn: node }; // a value, not executed
    if (ts.isFunctionLike(node) || ts.isClassLike(node)) return undefined; // not executed here
    if (ts.isObjectLiteralExpression(node)) {
      const props = new Map<string, Value>();
      for (const p of node.properties) {
        if (ts.isPropertyAssignment(p) && !ts.isComputedPropertyName(p.name))
          props.set(p.name.text, run(p.initializer));
        else if (ts.isShorthandPropertyAssignment(p))
          props.set(p.name.text, valueOf(checker.getShorthandAssignmentValueSymbol(p)));
        else if (ts.isSpreadAssignment(p) && isObj(run(p.expression))) {
          for (const [k, v] of (run(p.expression) as Obj).props) props.set(k, v);
        }
      }
      return { props };
    }
    if (ts.isExportAssignment(node)) {
      exported.set(node, run(node.expression));
      return undefined;
    }
    if (
      ts.isParenthesizedExpression(node) ||
      ts.isAwaitExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isNonNullExpression(node)
    ) {
      return run(node.expression);
    }
    if (ts.isIdentifier(node)) return lookup(node);
    if (ts.isPropertyAccessExpression(node)) {
      const owner = run(node.expression);
      return isObj(owner) ? owner.props.get(node.name.text) : lookup(node.name);
    }
    if (ts.isVariableDeclaration(node)) {
      const v = node.initializer ? run(node.initializer) : undefined;
      if (ts.isIdentifier(node.name)) {
        const s = checker.getSymbolAtLocation(node.name);
        if (s) env.set(s, v);
      } else if (ts.isObjectBindingPattern(node.name)) {
        for (const el of node.name.elements) {
          const key =
            el.propertyName && !ts.isComputedPropertyName(el.propertyName)
              ? el.propertyName.text
              : el.name.getText();
          const s = ts.isIdentifier(el.name) ? checker.getSymbolAtLocation(el.name) : undefined;
          if (s) env.set(s, isObj(v) ? v.props.get(key) : undefined);
        }
      }
      return undefined;
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const v = run(node.right);
      const s = ts.isIdentifier(node.left) ? checker.getSymbolAtLocation(node.left) : undefined;
      if (s) env.set(s, v);
      return v;
    }
    if (ts.isReturnStatement(node)) {
      const v = node.expression ? run(node.expression) : undefined;
      const frame = frames.at(-1);
      if (frame && v && !frame.result) frame.result = v;
      return undefined;
    }
    if (ts.isCallExpression(node)) {
      const kind = expressFactory(node);
      if (kind) {
        const inst: Instance = { kind, layers: [], mounted: false };
        instances.push(inst);
        node.arguments.forEach(run);
        return inst;
      }
      const e = unwrap(node.expression);
      if (ts.isPropertyAccessExpression(e)) {
        const receiver = run(e.expression);
        const m = e.name.text;
        if (isInstance(receiver) && m === 'route' && node.arguments[0])
          return { route: receiver, path: pathText(node.arguments[0]) };
        if ((isInstance(receiver) || isBuilder(receiver)) && (m === 'use' || METHODS.test(m))) {
          register(receiver, m === 'use' ? 'use' : m.toUpperCase(), node.arguments);
          return receiver;
        }
      }
      const args = node.arguments.map(run);
      const callee = run(e);
      const fn = isFnValue(callee) ? callee.fn : functionOf(node.expression);
      if (fn && inScope(fn) && (creators.has(fn) || args.some(holdsInstance)))
        return enter(fn, args);
      const made = functionOf(node); // a factory or wrapper call: its function, as a value
      return made ? { fn: made } : undefined;
    }
    ts.forEachChild(node, run);
    return undefined;
  }

  function execute(roots: ts.Node[]) {
    env = new Map();
    exported = new Map();
    instances = [];
    modulesRun = new Set();
    entered = new Set();
    for (const sf of ctx.files) runModule(sf);
    for (const fn of roots) if (!entered.has(fn)) enter(fn as ts.SignatureDeclaration, []);
  }
  // Dry run: creators entered from inside another creator are not roots.
  const candidates = [...creators].filter((fn) => idOf.has(fn));
  const nested = new Set<ts.Node>();
  for (const fn of candidates) {
    execute([fn]);
    for (const inner of entered) if (inner !== fn) nested.add(inner);
  }
  execute(candidates.filter((fn) => !nested.has(fn)));

  // ---- routes and middleware, following Express dispatch
  const join = (a: string, b: string) => {
    if (b === '/' || !b) return a || '/';
    if (a === '/' || !a) return b.startsWith('/') || b.startsWith('$') ? b : `/${b}`;
    return a.endsWith('}') || b.startsWith('$') || b.startsWith('/') ? `${a}${b}` : `${a}/${b}`;
  };
  const trim = (p: string) => (p.length > 1 ? p.replace(/\/$/, '') : p);
  /** Whether `prefix` (a use() path) matches the start of `path`; returns the rest, or undefined. */
  const strip = (prefix: string, path: string): string | undefined => {
    if (prefix === '/' || prefix === '') return path;
    const ps = prefix.split('/').filter(Boolean);
    const ss = path.split('/').filter(Boolean);
    if (ps.every((seg, i) => ss[i] !== undefined && (seg.startsWith(':') || seg === ss[i])))
      return `/${ss.slice(ps.length).join('/')}`;
    // Dynamic `${…}` prefixes: compare text, but only at a segment boundary.
    const rest = path.startsWith(prefix) ? path.slice(prefix.length) : undefined;
    return rest === undefined ? undefined : !rest ? '/' : /^[/$]/.test(rest) ? rest : undefined;
  };
  // A middleware that always calls `next('router')` skips the rest of its router.
  const exitsRouter = (fn: ts.SignatureDeclaration) => {
    const body = (fn as { body?: ts.Node }).body;
    const next = fn.parameters[2]?.name;
    if (!body || !next || !ts.isIdentifier(next)) return false;
    const nextSymbol = checker.getSymbolAtLocation(next);
    const top = ts.isBlock(body)
      ? body.statements.flatMap((st) => (ts.isExpressionStatement(st) ? [st.expression] : []))
      : [body as ts.Expression];
    return top.some((x) => {
      const call = unwrap(x);
      const arg =
        ts.isCallExpression(call) && call.arguments.length === 1
          ? unwrap(call.arguments[0]!)
          : undefined;
      return (
        !!arg &&
        ts.isStringLiteralLike(arg) &&
        arg.text === 'router' &&
        checker.getSymbolAtLocation(unwrap((call as ts.CallExpression).expression)) === nextSymbol
      );
    });
  };

  /** Middleware of `inst` that runs for `path` when no route inside it handles the request. */
  function passThrough(
    inst: Instance,
    path: string,
    out: ts.SignatureDeclaration[],
    seen = new Set<Instance>(),
  ) {
    if (seen.has(inst)) return;
    seen.add(inst);
    for (const layer of inst.layers) {
      if (layer.kind !== 'use') continue;
      const rest = strip(layer.path, path);
      if (rest === undefined) continue;
      for (const item of layer.items) {
        if ('inst' in item) passThrough(item.inst, rest, out, seen);
        else {
          out.push(item.fn);
          if (exitsRouter(item.fn)) return;
        }
      }
    }
  }

  const nodes: { id: string; kind: string; method: string; path: string }[] = [];
  const edges: { kind: string; from: string; to: string; confidence: string; order?: number }[] =
    [];
  /** chain: the layers leading to the route; path: the request path still to match at this level. */
  function walk(
    inst: Instance,
    prefix: string,
    chain: { inst: Instance; index: number; item: number }[],
    seen: Set<Instance>,
  ) {
    if (seen.has(inst)) return;
    inst.layers.forEach((layer, index) => {
      if (layer.kind === 'use') {
        layer.items.forEach((item, i) => {
          if ('inst' in item)
            walk(
              item.inst,
              join(prefix, layer.path),
              [...chain, { inst, index, item: i }],
              new Set([...seen, inst]),
            );
        });
        return;
      }
      const full = trim(join(prefix, layer.path));
      const fns = layer.items.flatMap((it) => ('fn' in it ? [it.fn] : []));
      const handler = fns.at(-1);
      if (!handler) return;
      const mws: ts.SignatureDeclaration[] = [];
      const levels = [...chain, { inst, index, item: -1 }];
      let rest = full;
      let level = 0;
      for (const { inst: at, index: stop, item } of levels) {
        let exited = false;
        for (let j = 0; j < stop && !exited; j++) {
          const l = at.layers[j]!;
          const r = l.kind === 'use' ? strip(l.path, rest) : undefined;
          if (r === undefined) continue;
          for (const it of l.items) {
            if ('inst' in it) passThrough(it.inst, r, mws);
            else {
              mws.push(it.fn);
              if (exitsRouter(it.fn)) exited = true;
            }
          }
        }
        if (exited) return; // the route is unreachable on this path
        const here = at.layers[stop]!;
        if (item >= 0) {
          for (const it of here.items.slice(0, item)) {
            if ('fn' in it) mws.push(it.fn);
            else passThrough(it.inst, strip(here.path, rest) ?? rest, mws);
          }
          rest = strip(here.path, rest) ?? rest;
        } else mws.push(...fns.slice(0, -1));
        level++;
      }
      const id = `entrypoint:${layer.method} ${full}#${nodes.length}`;
      nodes.push({ id, kind: 'entrypoint', method: layer.method, path: full });
      edges.push({ kind: 'handles', from: id, to: idOf.get(handler)!, confidence: 'confirmed' });
      [...new Set(mws.map((f) => idOf.get(f)!))].forEach((to, order) =>
        edges.push({ kind: 'middleware', from: id, to, confidence: 'confirmed', order }),
      );
    });
  }
  for (const inst of instances)
    if (inst.kind === 'app' && !inst.mounted) walk(inst, '/', [], new Set());
  return { nodes, edges };
}
