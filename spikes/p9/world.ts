// graph.json + source text -> a tile world and its quests. Pure and deterministic.
import type { Graph } from '@play-anything/model';

export interface Call {
  to: string;
  file: string;
  line: number;
  /** Every line that makes this call; `line` is the first. */
  lines: number[];
}
export interface Npc {
  id: string;
  label: string;
  kind: string;
  file: string;
  x: number;
  y: number;
  startLine: number;
  endLine: number;
  /** In call-site order, one per callee. */
  calls: Call[];
  callers: number;
}
export interface Room {
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  imports: string[];
}
export interface District {
  dir: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Step {
  npc: string;
  /** Who hands the request over, and where in the code; absent on the first step. */
  from?: string;
  file?: string;
  line?: number;
}
export interface Quest {
  title: string;
  /** The title was read from the source text around the handler, not from the graph. */
  route: boolean;
  steps: Step[];
}
export interface World {
  name: string;
  w: number;
  h: number;
  districts: District[];
  rooms: Room[];
  npcs: Npc[];
  quests: Quest[];
}

const MAX_STEPS = 9;
const MAX_QUESTS = 20;
const PITCH_X = 4;
const PITCH_Y = 3;

export const isTest = (file: string) =>
  /(^|\/)(tests?|__tests__|__mocks__|e2e|spec)\/|\.(test|spec)\.|(^|\/)[^/]*mock[^/]*$/i.test(file);
const dirOf = (file: string) => file.split('/').slice(0, -1).join('/') || '(root)';
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** `router.post('/users', ` right before an inline handler -> `POST /users`. */
export function routeTitle(source: string, startLine: number, startCol: number) {
  const lines = source.split('\n');
  const before = [
    ...lines.slice(Math.max(0, startLine - 4), startLine - 1),
    (lines[startLine - 1] ?? '').slice(0, startCol - 1),
  ].join('\n');
  // An unmatched `)` means that call ended before the handler.
  const m =
    /\.(get|post|put|patch|delete)\(\s*(['"`])(\/[^'"`\n]*)\2(?:[^;{}()]|\([^()]*\)|\()*$/.exec(
      before,
    );
  return m ? `${m[1]!.toUpperCase()} ${m[3]}` : undefined;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Places boxes left to right in rows, `gap` tiles apart; returns the total size. */
function pack(boxes: Box[], gap: number) {
  const area = boxes.reduce((sum, b) => sum + (b.w + gap) * (b.h + gap), 0);
  const max = Math.max(Math.sqrt(area) * 1.4, ...boxes.map((b) => b.w));
  let x = 0;
  let y = 0;
  let row = 0;
  let w = 0;
  for (const b of boxes) {
    if (x > 0 && x + b.w > max) {
      x = 0;
      y += row + gap;
      row = 0;
    }
    b.x = x;
    b.y = y;
    x += b.w + gap;
    row = Math.max(row, b.h);
    w = Math.max(w, x - gap);
  }
  return { w, h: y + row };
}

export function buildWorld(graph: Graph, sources: Record<string, string>): World {
  const npcs = new Map<string, Npc>();
  for (const n of graph.nodes) {
    if (n.kind !== 'symbol' || !n.location || isTest(n.location.file)) continue;
    const { file, startLine, endLine, startCol } = n.location;
    const label = n.id.slice(n.id.indexOf('#') + 1);
    npcs.set(n.id, {
      id: n.id,
      label: label.startsWith('<anonymous>')
        ? (routeTitle(sources[file] ?? '', startLine, startCol) ?? `anonymous @${startLine}`)
        : label,
      kind: n.symbolKind,
      file,
      x: 0,
      y: 0,
      startLine,
      endLine,
      calls: [],
      callers: 0,
    });
  }

  const imports = new Map<string, Set<string>>();
  const callSites: (Call & { from: string; col: number })[] = [];
  for (const e of graph.edges) {
    if (e.kind === 'imports') {
      const from = e.from.replace(/^file:/, '');
      if (!imports.has(from)) imports.set(from, new Set());
      if (e.to.startsWith('file:')) imports.get(from)!.add(e.to.slice(5));
    }
    if (e.kind !== 'calls' || e.from === e.to || !npcs.has(e.from) || !npcs.has(e.to)) continue;
    const sites = e.evidence
      .map((v) => v.location)
      .sort((a, b) => a.startLine - b.startLine || a.startCol - b.startCol);
    const site = sites[0]!;
    callSites.push({
      from: e.from,
      to: e.to,
      file: site.file,
      line: site.startLine,
      lines: sites.map((s) => s.startLine),
      col: site.startCol,
    });
  }
  callSites.sort((a, b) => a.line - b.line || a.col - b.col || byText(a.to, b.to));
  for (const { from, to, file, line, lines } of callSites) {
    npcs.get(from)!.calls.push({ to, file, line, lines });
    npcs.get(to)!.callers++;
  }

  // Rooms: one per file that has symbols, sized by how many live there.
  const byFile = Map.groupBy(npcs.values(), (n) => n.file);
  const rooms: Room[] = [...byFile.keys()].sort(byText).map((file) => {
    const people = byFile.get(file)!.sort((a, b) => a.startLine - b.startLine);
    const columns = Math.min(6, Math.ceil(Math.sqrt(people.length * 1.3)));
    const nameWidth = Math.ceil(file.split('/').at(-1)!.length / 3.2) + 1;
    const w = Math.max(columns * PITCH_X + 2, nameWidth, 7);
    const left = (w - columns * PITCH_X) / 2 + PITCH_X / 2;
    people.forEach((n, i) => {
      n.x = left + (i % columns) * PITCH_X;
      n.y = 2.5 + Math.floor(i / columns) * PITCH_Y;
    });
    const h = Math.ceil(people.length / columns) * PITCH_Y + 3;
    return { file, x: 0, y: 0, w, h, imports: [...(imports.get(file) ?? [])].sort(byText) };
  });

  const districts: District[] = [];
  for (const [dir, inside] of Map.groupBy(rooms, (r) => dirOf(r.file))) {
    const size = pack(inside, 3);
    for (const r of inside) {
      r.x += 2;
      r.y += 4;
    }
    const w = Math.max(size.w + 4, Math.ceil(dir.length / 2.2) + 2);
    districts.push({ dir, x: 0, y: 0, w, h: size.h + 7 });
  }
  const size = pack(districts, 3);
  for (const d of districts) {
    d.x += 4;
    d.y += 4;
    for (const r of rooms) {
      if (dirOf(r.file) !== d.dir) continue;
      r.x += d.x;
      r.y += d.y;
      for (const n of byFile.get(r.file)!) {
        n.x += r.x;
        n.y += r.y;
      }
    }
  }

  return {
    name: graph.repository.name,
    w: size.w + 8,
    h: size.h + 8,
    districts,
    rooms,
    npcs: [...npcs.values()],
    quests: buildQuests(npcs),
  };
}

/** One quest per function that starts a call chain: depth first, in call-site order, each stop once. */
function buildQuests(npcs: Map<string, Npc>): Quest[] {
  const quests: Quest[] = [];
  for (const root of npcs.values()) {
    if (root.callers > 0 || root.calls.length === 0) continue;
    const steps: Step[] = [{ npc: root.id }];
    const seen = new Set([root.id]);
    const visit = (id: string) => {
      for (const c of npcs.get(id)!.calls) {
        if (seen.has(c.to) || steps.length >= MAX_STEPS) continue;
        seen.add(c.to);
        steps.push({ npc: c.to, from: id, file: c.file, line: c.line });
        visit(c.to);
      }
    };
    visit(root.id);
    quests.push({
      title: root.label,
      route: /^(GET|POST|PUT|PATCH|DELETE) /.test(root.label),
      steps,
    });
  }
  // Short quests first, so the first one teaches the game. With too many, keep an even spread of
  // lengths instead of only the short ones.
  const routes = quests.filter((q) => q.route);
  const pool = (routes.length >= MAX_QUESTS ? routes : quests).sort(
    (a, b) =>
      Number(b.route) - Number(a.route) ||
      a.steps.length - b.steps.length ||
      byText(a.title, b.title),
  );
  if (pool.length <= MAX_QUESTS) return pool;
  return Array.from(
    { length: MAX_QUESTS },
    (_, i) => pool[Math.round((i * (pool.length - 1)) / (MAX_QUESTS - 1))]!,
  );
}

/** 1 = wall. Each room has a two-tile door in the middle of its bottom wall. */
export function solidTiles(world: World): Uint8Array {
  const solid = new Uint8Array(world.w * world.h);
  for (const r of world.rooms) {
    const door = r.x + Math.floor(r.w / 2) - 1;
    for (let x = r.x; x < r.x + r.w; x++) {
      solid[r.y * world.w + x] = 1;
      if (x !== door && x !== door + 1) solid[(r.y + r.h - 1) * world.w + x] = 1;
    }
    for (let y = r.y; y < r.y + r.h; y++) {
      solid[y * world.w + r.x] = 1;
      solid[y * world.w + r.x + r.w - 1] = 1;
    }
  }
  return solid;
}

/** Shortest walk between two tiles as tile indexes, both ends included; empty if there is none. */
export function findPath(world: World, solid: Uint8Array, from: number, to: number): number[] {
  const prev = new Int32Array(solid.length).fill(-1);
  prev[from] = from;
  const queue = [from];
  for (let i = 0; i < queue.length && prev[to] === -1; i++) {
    const at = queue[i]!;
    const x = at % world.w;
    const around = [x > 0 ? at - 1 : -1, x < world.w - 1 ? at + 1 : -1, at - world.w, at + world.w];
    for (const next of around) {
      if (next < 0 || next >= solid.length || solid[next] || prev[next] !== -1) continue;
      prev[next] = at;
      queue.push(next);
    }
  }
  if (prev[to] === -1) return [];
  const path = [to];
  while (path[0] !== from) path.unshift(prev[path[0]!]!);
  return path;
}

export const tileOf = (world: World, x: number, y: number) =>
  Math.floor(y) * world.w + Math.floor(x);
