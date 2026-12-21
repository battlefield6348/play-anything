import type {
  Confidence,
  Edge,
  EdgeKind,
  Evidence,
  Graph,
  Location,
  Node,
  NodeKind,
} from './graph.js';
import { ID_PREFIX } from './graph.js';

// Rules the JSON Schema cannot express: references, identity, endpoint kinds and confidence.

/** Allowed (from, to) node kinds of each edge kind; `class→method` is checked on symbolKind. */
const ENDPOINTS: Record<EdgeKind, [NodeKind, NodeKind][]> = {
  contains: [
    ['repository', 'module'],
    ['module', 'module'],
    ['module', 'file'],
    ['file', 'symbol'],
    ['symbol', 'symbol'],
  ],
  imports: [
    ['file', 'file'],
    ['file', 'external'],
  ],
  // Module-level calls have the file as their source.
  calls: [
    ['symbol', 'symbol'],
    ['file', 'symbol'],
  ],
  handles: [['entrypoint', 'symbol']],
  middleware: [['entrypoint', 'symbol']],
  'uses-external': [
    ['symbol', 'external'],
    ['file', 'external'],
  ],
  implements: [['symbol', 'symbol']],
  extends: [['symbol', 'symbol']],
};

/** The confidence each evidence type supports, highest first (codebase-model §4). */
const RANK: Confidence[] = ['confirmed', 'observed', 'inferred', 'generated'];
const SUPPORTS: Record<Evidence['type'], Confidence> = {
  syntax: 'confirmed',
  semantic: 'confirmed',
  runtime: 'observed',
  heuristic: 'inferred',
  llm: 'generated',
};

/** Edges a flow step may follow. */
const FLOW_EDGES = new Set<EdgeKind>(['handles', 'middleware', 'calls']);
const CALLER_KINDS = new Set<NodeKind | undefined>(['symbol', 'file']);

/** Every invariant violation in `graph`, one message each; empty when it holds. */
export function invariantErrors(graph: Graph): string[] {
  const errors: string[] = [];
  const nodes = new Map<string, Node>();
  const edges = new Map<string, Edge>();
  const analyzers = new Set(graph.analysis.analyzers.map((a) => a.id));

  const checkLocation = (where: string, l: Location) => {
    if (l.endLine < l.startLine || (l.endLine === l.startLine && l.endCol < l.startCol))
      errors.push(`${where}: location ends before it starts`);
  };
  const checkFact = (where: string, fact: Node | Edge) => {
    if (fact.evidence.length === 0) {
      errors.push(`${where}: no evidence`);
      return;
    }
    fact.evidence.forEach((e, i) => {
      if (!analyzers.has(e.analyzer))
        errors.push(`${where}: evidence ${i} names unknown analyzer ${e.analyzer}`);
      checkLocation(`${where}: evidence ${i}`, e.location);
    });
    // Rule 2: with several pieces of evidence, the confidence is the highest one.
    const best = RANK.find((c) => fact.evidence.some((e) => SUPPORTS[e.type] === c));
    if (fact.confidence !== best)
      errors.push(`${where}: confidence ${fact.confidence} does not match its evidence (${best})`);
  };

  for (const node of graph.nodes) {
    if (nodes.has(node.id)) errors.push(`node ${node.id}: duplicate id`);
    nodes.set(node.id, node);
    if (!node.id.startsWith(`${ID_PREFIX[node.kind]}:`))
      errors.push(`node ${node.id}: a ${node.kind} id must start with ${ID_PREFIX[node.kind]}:`);
    if (node.location) checkLocation(`node ${node.id}`, node.location);
    // Rule 1: LLM output may only describe a node, and v0 has no description field.
    if (node.confidence === 'generated' || node.evidence.some((e) => e.type === 'llm'))
      errors.push(`node ${node.id}: an LLM cannot create a node`);
    else checkFact(`node ${node.id}`, node);
  }

  const middlewareOrder = new Set<string>();
  for (const edge of graph.edges) {
    const where = `edge ${edge.id}`;
    if (edges.has(edge.id)) errors.push(`${where}: duplicate id`);
    edges.set(edge.id, edge);
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    if (!from) errors.push(`${where}: from ${edge.from} is not a node`);
    if (!to) errors.push(`${where}: to ${edge.to} is not a node`);
    if (from && to) {
      const allowed = ENDPOINTS[edge.kind].some(([f, t]) => f === from.kind && t === to.kind);
      const classMethod =
        edge.kind !== 'contains' ||
        from.kind !== 'symbol' ||
        (from.symbolKind === 'class' && to.kind === 'symbol' && to.symbolKind === 'method');
      if (!allowed || !classMethod)
        errors.push(`${where}: a ${edge.kind} edge cannot go from a ${from.kind} to a ${to.kind}`);
    }
    if ((edge.kind === 'middleware') !== (edge.order !== undefined))
      errors.push(`${where}: order is required on middleware edges and only there`);
    if (edge.kind === 'middleware') {
      const key = `${edge.from} ${edge.order}`;
      if (middlewareOrder.has(key)) errors.push(`${where}: middleware order ${edge.order} repeats`);
      middlewareOrder.add(key);
    }
    // Rule 1: an LLM never creates structural edges, and every v0 edge kind is structural.
    if (edge.confidence === 'generated' || edge.evidence.some((e) => e.type === 'llm'))
      errors.push(`${where}: an LLM cannot create a ${edge.kind} edge`);
    else checkFact(where, edge);
  }

  const flowIds = new Set<string>();
  for (const flow of graph.flows) {
    const where = `flow ${flow.id}`;
    if (flowIds.has(flow.id)) errors.push(`${where}: duplicate id`);
    flowIds.add(flow.id);
    if (nodes.get(flow.entry)?.kind !== 'entrypoint')
      errors.push(`${where}: entry ${flow.entry} is not an entrypoint`);
    for (const step of flow.steps) {
      if (!nodes.has(step.node)) errors.push(`${where}: step ${step.node} is not a node`);
      if (step.via === undefined) continue;
      const via = edges.get(step.via);
      if (!via) errors.push(`${where}: step via ${step.via} is not an edge`);
      else if (!FLOW_EDGES.has(via.kind) || via.to !== step.node)
        errors.push(`${where}: step via ${step.via} does not lead to ${step.node}`);
    }
    if (flow.truncated && !CALLER_KINDS.has(nodes.get(flow.truncated.at)?.kind))
      errors.push(`${where}: truncated at ${flow.truncated.at}, which is not a symbol or file`);
    for (const u of flow.unresolved) {
      if (!CALLER_KINDS.has(nodes.get(u.at)?.kind))
        errors.push(`${where}: unresolved at ${u.at}, which is not a symbol or file`);
      checkLocation(`${where}: unresolved at ${u.at}`, u.callSite);
    }
  }

  for (const d of graph.diagnostics) {
    if (d.node !== undefined && !nodes.has(d.node))
      errors.push(`diagnostic ${d.code}: node ${d.node} is not a node`);
    if (d.location) checkLocation(`diagnostic ${d.code}`, d.location);
    if (d.reason !== undefined && d.code !== 'unresolved-call')
      errors.push(`diagnostic ${d.code}: reason belongs to unresolved-call only`);
  }
  return errors;
}
