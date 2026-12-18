// T-P2-04: turn a Jelly call graph (`-j` output) into the eval's prediction format.
// stdin: Jelly JSON, a NUL byte, then the TS spike's prediction for the same repo. Symbol names
// come from the TS spike's nodes (matched by file and line range) so both tools are scored on
// the same names; only the call edges come from Jelly. Routes and imports: Jelly has neither.
//   node spikes/p2/jelly/convert.ts < input > prediction.json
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
const [jellyText, spikeText] = Buffer.concat(chunks).toString('utf8').split('\0');
if (spikeText === undefined) throw new Error('expected Jelly JSON, NUL, then the TS prediction');
const jelly = JSON.parse(jellyText!) as Jelly;
const symbols = (JSON.parse(spikeText) as { nodes: Node[] }).nodes.filter(
  (n) => n.kind === 'symbol' && n.location,
);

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
const byRange = new Map(
  symbols.map((n) => [`${n.location!.file}:${n.location!.startLine}:${n.location!.endLine}`, n.id]),
);
const files = new Set(symbols.map((n) => n.location!.file));
// A class's `new` goes to its declared constructor when there is one (GT-CONVENTIONS).
const ids = new Set(symbols.map((n) => n.id));
const named = (loc: ReturnType<typeof parse>) => {
  const id = byRange.get(`${loc.file}:${loc.startLine}:${loc.endLine}`);
  return id && ids.has(`${id}.constructor`) ? `${id}.constructor` : id;
};
// Callers: Jelly's own functions (with columns), innermost first, that are named symbols;
// calls inside unnamed callbacks go to the enclosing symbol, else to the module.
const functions = Object.values(jelly.functions).map(parse);
const before = (l1: number, c1: number, l2: number, c2: number) =>
  l1 < l2 || (l1 === l2 && c1 <= c2);
const callerAt = (site: ReturnType<typeof parse>) => {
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
    const id = byRange.get(`${f.file}:${f.startLine}:${f.endLine}`);
    if (id) return id;
  }
  return `sym:${site.file}#<module>`;
};

const targets = Map.groupBy(jelly.call2fun, ([call]) => call);
const edges = [];
for (const [call, pairs] of targets) {
  const site = parse(jelly.calls[call]!);
  if (!files.has(site.file)) continue; // tests and files outside the analyzed set
  const to = [
    ...new Set(
      pairs.flatMap(([, fun]) => {
        const id = named(parse(jelly.functions[fun]!));
        return id ? [id] : []; // unnamed callbacks are not symbols (GT-CONVENTIONS)
      }),
    ),
  ];
  for (const target of to)
    edges.push({
      kind: 'calls',
      from: callerAt(site),
      to: target,
      confidence: pairs.length === 1 ? 'confirmed' : 'inferred',
      evidence: [
        { location: { file: site.file, startLine: site.startLine, startCol: site.startCol } },
      ],
    });
}
console.log(JSON.stringify({ nodes: symbols, edges }));
