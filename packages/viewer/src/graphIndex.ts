// What the views need from a graph, computed once: nesting from `contains` edges, callers and
// callees, and the elements Cytoscape draws.
import { ID_PREFIX, type Edge, type Graph, type Node } from '@play-anything/model';

export interface GraphIndex {
  byId: Map<string, Node>;
  /** From `contains` edges: file → symbol, class → method. */
  parent: Map<string, string>;
  children: Map<string, string[]>;
  /** Nodes with no parent, files first, each list sorted by name. */
  roots: string[];
  /** Outgoing and incoming edges other than `contains`. */
  out: Map<string, Edge[]>;
  in: Map<string, Edge[]>;
}

const push = <K, V>(map: Map<K, V[]>, key: K, value: V) => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};

/** Whether `a` is `b` or one of its ancestors. */
function isAncestor(parent: Map<string, string>, a: string, b: string): boolean {
  for (let at: string | undefined = b; at !== undefined; at = parent.get(at))
    if (at === a) return true;
  return false;
}

/** What a list or the map shows: a file's repo path (its name alone repeats across folders). */
export const label = (node: Node) =>
  node.kind === 'file' && node.id.startsWith(`${ID_PREFIX.file}:`)
    ? node.id.slice(ID_PREFIX.file.length + 1)
    : node.name;

export function indexGraph(graph: Graph): GraphIndex {
  // The first node with an id wins, as on the map (see toElements).
  const byId = new Map(graph.nodes.map((n) => [n.id, n]).reverse() as [string, Node][]);
  const parent = new Map<string, string>();
  const children = new Map<string, string[]>();
  const out = new Map<string, Edge[]>();
  const incoming = new Map<string, Edge[]>();
  for (const edge of graph.edges) {
    if (!byId.has(edge.from) || !byId.has(edge.to)) continue;
    if (edge.kind === 'contains') {
      // A node has one parent, and nesting may not loop; other `contains` edges are ignored.
      if (parent.has(edge.to) || isAncestor(parent, edge.to, edge.from)) continue;
      parent.set(edge.to, edge.from);
      push(children, edge.from, edge.to);
    } else {
      push(out, edge.from, edge);
      push(incoming, edge.to, edge);
    }
  }
  const byName = (a: string, b: string) => {
    const x = byId.get(a)!;
    const y = byId.get(b)!;
    return (
      (x.kind === 'file' ? 0 : 1) - (y.kind === 'file' ? 0 : 1) ||
      label(x).localeCompare(label(y)) ||
      (a < b ? -1 : 1)
    );
  };
  for (const list of children.values()) list.sort(byName);
  const roots = [...byId.keys()].filter((id) => !parent.has(id)).sort(byName);
  return { byId, parent, children, roots, out, in: incoming };
}

export interface Element {
  group: 'nodes' | 'edges';
  data: Record<string, string>;
  classes?: string;
}

/** Cytoscape elements: nodes nested by `contains` (compound), and the other edges. */
export function toElements(graph: Graph, index: GraphIndex): Element[] {
  // Cytoscape throws on a repeated id (nodes and edges share one id space); a hand-edited
  // graph.json may have one, so only the first element with an id is drawn.
  const seen = new Set<string>();
  const first = (id: string) => !seen.has(id) && seen.add(id) !== undefined;
  const nodes: Element[] = graph.nodes
    .filter((n) => first(n.id))
    .map((n) => {
      const parent = index.parent.get(n.id);
      return {
        group: 'nodes',
        data: { id: n.id, label: label(n), ...(parent === undefined ? {} : { parent }) },
        classes: n.kind === 'symbol' ? `symbol ${n.symbolKind}` : n.kind,
      };
    });
  const edges: Element[] = graph.edges
    .filter(
      (e) => e.kind !== 'contains' && index.byId.has(e.from) && index.byId.has(e.to) && first(e.id),
    )
    .map((e) => ({
      group: 'edges',
      data: { id: e.id, source: e.from, target: e.to },
      classes: `${e.kind} ${e.confidence}`,
    }));
  return [...nodes, ...edges];
}
