// T-P2-04: turn a Jelly call graph (`-j` output) into the eval's prediction format.
// stdin: Jelly JSON, NUL, the TS spike's prediction for the same repo, NUL, then the `git grep -z -n`
// stream of the sources (as extract.sh feeds them). Symbol names come from the TS spike's nodes
// (matched by file and line range) so both tools are scored on the same names; only the call
// edges come from Jelly. Routes and imports: Jelly has neither.
//   node spikes/p2/jelly/convert.ts < input > prediction.json
import ts from 'typescript';

interface Jelly {
  files: string[];
  functions: Record<string, string>;
  calls: Record<string, string>;
  call2fun: [number, number][];
}
interface Node {
  id: string;
  kind: string;
  location?: { file: string; startLine: number; endLine: number };
}

const chunks: Buffer[] = [];
for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
const input = Buffer.concat(chunks).toString('utf8');
const cut1 = input.indexOf('\0');
const cut2 = input.indexOf('\0', cut1 + 1);
if (cut1 < 0 || cut2 < 0) throw new Error('expected Jelly JSON, NUL, TS prediction, NUL, sources');
const jelly = JSON.parse(input.slice(0, cut1)) as Jelly;
const symbols = (JSON.parse(input.slice(cut1 + 1, cut2)) as { nodes: Node[] }).nodes.filter(
  (n) => n.kind === 'symbol' && n.location,
);

// Sources: "label\0line\0text" records; the label ends with the path Jelly reports.
const lines = new Map<string, string[]>();
for (const record of input.slice(cut2 + 1).split('\n')) {
  if (!record) continue;
  const [label = '', , ...rest] = record.split('\0');
  (lines.get(label) ?? lines.set(label, []).get(label)!).push(rest.join('\0'));
}
const sources = new Map<string, ts.SourceFile | undefined>();
const sourceOf = (file: string) => {
  if (!sources.has(file)) {
    const label = [...lines.keys()].find(
      (l) => l === file || l.endsWith(`/${file}`) || l.endsWith(`:${file}`),
    );
    sources.set(
      file,
      label
        ? ts.createSourceFile(file, lines.get(label)!.join('\n'), ts.ScriptTarget.Latest, true)
        : undefined,
    );
  }
  return sources.get(file);
};

// "file:startLine:startCol:endLine:endCol", file an index into jelly.files; columns 1-based.
const parse = (loc: string) => {
  const [file, startLine, startCol, endLine, endCol] = loc.split(':').map(Number) as number[];
  return {
    file: jelly.files[file!]!,
    startLine: startLine!,
    startCol: startCol!,
    endLine: endLine!,
    endCol: endCol!,
  };
};
type Loc = ReturnType<typeof parse>;

const byRange = new Map(
  symbols.map((n) => [`${n.location!.file}:${n.location!.startLine}:${n.location!.endLine}`, n.id]),
);
// Jelly gives a class's range for its constructor: `new X` and calls inside the constructor go to
// the declared constructor when there is one (GT-CONVENTIONS).
const ids = new Set(symbols.map((n) => n.id));
const named = (loc: Loc) => {
  const id = byRange.get(`${loc.file}:${loc.startLine}:${loc.endLine}`);
  return id && ids.has(`${id}.constructor`) ? `${id}.constructor` : id;
};
// Callers: Jelly's own functions (with columns), innermost first, that are named symbols;
// calls inside unnamed callbacks go to the enclosing symbol, else to the module.
const functions = Object.values(jelly.functions).map(parse);
const before = (l1: number, c1: number, l2: number, c2: number) =>
  l1 < l2 || (l1 === l2 && c1 <= c2);
const callerAt = (site: Loc) => {
  const enclosing = functions
    .filter(
      (f) =>
        f.file === site.file &&
        before(f.startLine, f.startCol, site.startLine, site.startCol) &&
        before(site.startLine, site.startCol, f.endLine, f.endCol) &&
        !(f.startLine === site.startLine && f.startCol === site.startCol),
    )
    .sort((a, b) => (before(a.startLine, a.startCol, b.startLine, b.startCol) ? 1 : -1));
  for (const f of enclosing) {
    const id = named(f);
    if (id) return id;
  }
  return `sym:${site.file}#<module>`;
};

// The eval locates a call by its called name (eval/src/sample.ts), as the TS spike reports it;
// Jelly gives the start of the call expression.
const unwrap = (e: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(e) ||
  ts.isAsExpression(e) ||
  ts.isNonNullExpression(e) ||
  ts.isSatisfiesExpression(e)
    ? unwrap(e.expression)
    : e;
const nameColumn = (site: Loc) => {
  const sf = sourceOf(site.file);
  if (!sf) throw new Error(`No source for ${site.file}`);
  const start = sf.getPositionOfLineAndCharacter(site.startLine - 1, site.startCol - 1);
  const end = sf.getPositionOfLineAndCharacter(site.endLine - 1, site.endCol - 1);
  let found: ts.CallExpression | ts.NewExpression | undefined;
  const visit = (n: ts.Node): void => {
    if (n.getStart(sf) > start || n.end < start) return;
    if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && n.getStart(sf) === start)
      if (!found || Math.abs(n.end - end) < Math.abs(found.end - end)) found = n; // a().b(): by range
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (!found?.expression) return { line: site.startLine, col: site.startCol };
  const e = unwrap(found.expression);
  const at = ts.isFunctionLike(e) ? e : ts.isPropertyAccessExpression(e) ? e.name : e;
  const { line, character } = sf.getLineAndCharacterOfPosition(at.getStart(sf));
  return { line: line + 1, col: character + 1 };
};

const edges = [];
for (const [call, pairs] of Map.groupBy(jelly.call2fun, ([c]) => c)) {
  const site = parse(jelly.calls[call]!);
  const to = [...new Set(pairs.flatMap(([, fun]) => named(parse(jelly.functions[fun]!)) ?? []))];
  if (!to.length) continue; // only unnamed callbacks: not symbols (GT-CONVENTIONS)
  const { line, col } = nameColumn(site);
  for (const target of to)
    edges.push({
      kind: 'calls',
      from: callerAt(site),
      to: target,
      confidence: to.length === 1 ? 'confirmed' : 'inferred',
      evidence: [{ location: { file: site.file, startLine: line, startCol: col } }],
    });
}
console.log(JSON.stringify({ nodes: symbols, edges }));
