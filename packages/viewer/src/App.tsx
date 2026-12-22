import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Graph } from '@play-anything/model';
import { GraphView } from './GraphView.js';
import { indexGraph, toElements } from './graphIndex.js';
import { Inspect } from './Inspect.js';
import { loadGraph, type LoadResult } from './load.js';
import { Outline } from './Outline.js';
import { packLayout } from './packLayout.js';

export function App({ load = loadGraph }: { load?: () => Promise<LoadResult> }) {
  const [result, setResult] = useState<LoadResult | undefined>();
  useEffect(() => {
    void load().then(setResult);
  }, [load]);

  if (result === undefined) return <p role="status">Loading graph…</p>;
  if (result.kind === 'error')
    return (
      <div role="alert" className="problem">
        <h1>Cannot open this graph</h1>
        <p>{result.message}</p>
      </div>
    );
  if (result.kind === 'incompatible')
    return (
      <div role="alert" className="problem">
        <h1>This graph was made by a different version</h1>
        <p>
          The file uses schema {result.found}; this Viewer reads {result.expected}. Run{' '}
          <code>play-anything analyze</code> again to create a new graph.
        </p>
      </div>
    );
  return (
    <Fallback>
      <Explorer graph={result.graph} />
    </Fallback>
  );
}

/** A graph that passes the checks but is malformed deeper down shows a message, not a blank page. */
class Fallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="problem">
        <h1>Cannot show this graph</h1>
        <p>
          Part of graph.json is malformed. Run <code>play-anything analyze</code> again to create a
          new graph.
        </p>
      </div>
    );
  }
}

function Explorer({ graph }: { graph: Graph }) {
  const index = useMemo(() => indexGraph(graph), [graph]);
  const elements = useMemo(() => toElements(graph, index), [graph, index]);
  const positions = useMemo(() => packLayout(index), [index]);
  const [selected, setSelected] = useState<string | undefined>();
  return (
    <div className="explorer">
      <Summary graph={graph} />
      <div className="panes">
        <Outline index={index} selected={selected} onSelect={setSelected} />
        <GraphView
          elements={elements}
          positions={positions}
          selected={selected}
          onSelect={setSelected}
        />
        <Inspect index={index} id={selected} onSelect={setSelected} />
      </div>
    </div>
  );
}

function Summary({ graph }: { graph: Graph }) {
  const count = (severity: string) =>
    graph.diagnostics.filter((d) => d.severity === severity).length;
  return (
    <header className="summary">
      <div>
        <h1>{graph.repository.name}</h1>
        <p className="meta">
          {graph.repository.commit ? `commit ${graph.repository.commit.slice(0, 12)} · ` : ''}
          analyzed {graph.analysis.startedAt} · schema {graph.schemaVersion}
          {graph.analysis.partial ? ' · partial: a limit was reached' : ''}
        </p>
      </div>
      <dl className="counts">
        <dt>Nodes</dt>
        <dd data-testid="nodes">{graph.nodes.length}</dd>
        <dt>Edges</dt>
        <dd data-testid="edges">{graph.edges.length}</dd>
        <dt>Flows</dt>
        <dd data-testid="flows">{graph.flows.length}</dd>
        <dt>Warnings</dt>
        <dd data-testid="warnings">{count('warning') + count('error')}</dd>
      </dl>
    </header>
  );
}
