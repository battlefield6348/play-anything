import { ID_PREFIX, type EdgeKind, type Graph, type Location, type NodeKind } from './graph.js';

// Rules the JSON Schema cannot express: references, identity and endpoint kinds.

/** Allowed node kinds at each end of an edge. */
const ENDPOINTS: Record<EdgeKind, [from: NodeKind[], to: NodeKind[]]> = {
  contains: [
    ['repository', 'module', 'file', 'symbol'],
    ['module', 'file', 'symbol'],
  ],
  imports: [['file'], ['file', 'external']],
  // Module-level calls have the file as their source.
  calls: [['symbol', 'file'], ['symbol']],
  handles: [['entrypoint'], ['symbol']],
  middleware: [['entrypoint'], ['symbol']],
  'uses-external': [['symbol', 'file'], ['external']],
  implements: [['symbol'], ['symbol']],
  extends: [['symbol'], ['symbol']],
};

/** Every invariant violation in `graph`, one message each; empty when it holds. */
export function invariantErrors(graph: Graph): string[] {
  const errors: string[] = [];
  const nodes = new Map<string, NodeKind>();
  const edges = new Set<string>();
  const analyzers = new Set(graph.analysis.analyzers.map((a) => a.id));

  const checkLocation = (where: string, l: Location) => {
    if (l.endLine < l.startLine || (l.endLine === l.startLine && l.endCol < l.startCol))
      errors.push(`${where}: location ends before it starts`);
  };
  const checkFact = (where: string, fact: Graph['nodes'][number] | Graph['edges'][number]) => {
    if (fact.evidence.length === 0) errors.push(`${where}: no evidence`);
    fact.evidence.forEach((e, i) => {
      if (!analyzers.has(e.analyzer))
        errors.push(`${where}: evidence ${i} names unknown analyzer ${e.analyzer}`);
      checkLocation(`${where}: evidence ${i}`, e.location);
    });
  };

  for (const node of graph.nodes) {
    if (nodes.has(node.id)) errors.push(`node ${node.id}: duplicate id`);
    nodes.set(node.id, node.kind);
    if (!node.id.startsWith(`${ID_PREFIX[node.kind]}:`))
      errors.push(`node ${node.id}: a ${node.kind} id must start with ${ID_PREFIX[node.kind]}:`);
    if (node.location) checkLocation(`node ${node.id}`, node.location);
    checkFact(`node ${node.id}`, node);
  }

  for (const edge of graph.edges) {
    const where = `edge ${edge.id}`;
    if (edges.has(edge.id)) errors.push(`${where}: duplicate id`);
    edges.add(edge.id);
    const [fromKinds, toKinds] = ENDPOINTS[edge.kind];
    for (const [end, id, allowed] of [
      ['from', edge.from, fromKinds],
      ['to', edge.to, toKinds],
    ] as const) {
      const kind = nodes.get(id);
      if (!kind) errors.push(`${where}: ${end} ${id} is not a node`);
      else if (!allowed.includes(kind))
        errors.push(`${where}: a ${edge.kind} edge cannot go ${end} a ${kind}`);
    }
    if ((edge.kind === 'middleware') !== (edge.order !== undefined))
      errors.push(`${where}: order is required on middleware edges and only there`);
    checkFact(where, edge);
  }

  for (const flow of graph.flows) {
    const where = `flow ${flow.id}`;
    if (nodes.get(flow.entry) !== 'entrypoint')
      errors.push(`${where}: entry ${flow.entry} is not an entrypoint`);
    for (const step of flow.steps) {
      if (!nodes.has(step.node)) errors.push(`${where}: step ${step.node} is not a node`);
      if (step.via !== undefined && !edges.has(step.via))
        errors.push(`${where}: step via ${step.via} is not an edge`);
    }
    if (flow.truncated && !nodes.has(flow.truncated.at))
      errors.push(`${where}: truncated at ${flow.truncated.at}, which is not a node`);
    for (const u of flow.unresolved) {
      if (!nodes.has(u.at)) errors.push(`${where}: unresolved at ${u.at}, which is not a node`);
      checkLocation(`${where}: unresolved at ${u.at}`, u.callSite);
    }
  }

  for (const d of graph.diagnostics) {
    if (d.node !== undefined && !nodes.has(d.node))
      errors.push(`diagnostic ${d.code}: node ${d.node} is not a node`);
    if (d.location) checkLocation(`diagnostic ${d.code}`, d.location);
  }
  return errors;
}
