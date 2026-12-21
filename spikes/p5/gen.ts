// T-P5-01 spike: a deterministic synthetic graph shaped like IR v0 (files containing symbols,
// imports between files, calls between symbols), positioned in advance as elkjs would (D10),
// so the measurement covers rendering only.  node gen.ts [nodes] > dist/graph.js
// The page JSON.parses the string, as it would a fetched graph.json.
const total = Number(process.argv[2] ?? 5000);
const FILES = Math.round(total / 10);
const SYMBOLS = total - FILES;

// mulberry32: same graph on every run.
let seed = 0x5eed;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (n: number) => Math.floor(random() * n);

type Node = {
  id: string;
  label: string;
  kind: 'file' | 'symbol';
  parent?: string;
  x: number;
  y: number;
};
type Edge = { id: string; source: string; target: string; kind: 'imports' | 'calls' };
const nodes: Node[] = [];
const edges: Edge[] = [];

const columns = Math.ceil(Math.sqrt(FILES));
const CELL = 260; // a file box holds a 3-column grid of symbols, 70 px apart
const members: string[][] = [];
for (let f = 0; f < FILES; f++) {
  const id = `file:src/module${Math.floor(f / 20)}/file${f}.ts`;
  const x = (f % columns) * CELL;
  const y = Math.floor(f / columns) * CELL;
  nodes.push({ id, label: `file${f}.ts`, kind: 'file', x, y });
  members.push([]);
}
for (let s = 0; s < SYMBOLS; s++) {
  const f = s % FILES;
  const k = members[f]!.length;
  const file = nodes[f]!;
  const id = `sym:${file.id.slice(5)}#handler${s}`;
  members[f]!.push(id);
  nodes.push({
    id,
    label: `handler${s}`,
    kind: 'symbol',
    parent: file.id,
    x: file.x + (k % 3) * 70,
    y: file.y + Math.floor(k / 3) * 70,
  });
}

// Calls mostly stay near the caller's file, as in real code; imports follow the calls.
const near = (f: number) => {
  if (random() < 0.3) return pick(FILES);
  return Math.min(FILES - 1, Math.max(0, f + pick(2 * columns + 1) - columns));
};
const imports = new Set<string>();
const calls = new Set<string>();
for (let f = 0; f < FILES; f++) {
  for (const source of members[f]!) {
    for (let c = 1 + pick(2); c > 0; c--) {
      const g = near(f);
      const target = members[g]![pick(members[g]!.length)]!;
      // The IR keys edges by kind/from/to, so one call edge per pair.
      if (target === source || calls.has(`${source}>${target}`)) continue;
      calls.add(`${source}>${target}`);
      edges.push({ id: `call${edges.length}`, source, target, kind: 'calls' });
      if (g !== f) imports.add(`${f}>${g}`);
    }
  }
}
for (const pair of imports) {
  const [f, g] = pair.split('>').map(Number) as [number, number];
  edges.push({
    id: `import${edges.length}`,
    source: nodes[f]!.id,
    target: nodes[g]!.id,
    kind: 'imports',
  });
}

process.stdout.write(`window.__graphJson = ${JSON.stringify(JSON.stringify({ nodes, edges }))};
`);
console.error(`graph: ${nodes.length} nodes (${FILES} files), ${edges.length} edges`);
