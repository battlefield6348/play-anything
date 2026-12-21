import { useEffect, useState } from 'react';
import type { Graph } from '@play-anything/model';
import { loadGraph, type LoadResult } from './load.js';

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
  return <Summary graph={result.graph} />;
}

function Summary({ graph }: { graph: Graph }) {
  const count = (severity: string) =>
    graph.diagnostics.filter((d) => d.severity === severity).length;
  return (
    <main>
      <header>
        <h1>{graph.repository.name}</h1>
        <p className="meta">
          {graph.repository.commit ? `commit ${graph.repository.commit.slice(0, 12)} · ` : ''}
          analyzed {graph.analysis.startedAt} · schema {graph.schemaVersion}
          {graph.analysis.partial ? ' · partial: a limit was reached' : ''}
        </p>
      </header>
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
    </main>
  );
}
