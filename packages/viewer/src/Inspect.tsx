// Inspect panel (T-P5-05): what the IR says about one node: evidence with exact locations, the
// nodes it calls and is called by, and its source lines when serve can provide them.
import { useEffect, useRef, useState } from 'react';
import type { Edge, Location } from '@play-anything/model';
import type { GraphIndex } from './graphIndex.js';
import { loadSource } from './source.js';

const where = (l: Location) => `${l.file}:${l.startLine}–${l.endLine}`;

export function Inspect({
  index,
  id,
  onSelect,
}: {
  index: GraphIndex;
  id: string | undefined;
  onSelect: (id: string) => void;
}) {
  const node = id === undefined ? undefined : index.byId.get(id);
  const location = node?.location ?? node?.evidence[0]?.location;
  const file = location?.file;
  const [source, setSource] = useState<{ file: string; lines: string[] } | undefined>();
  const heading = useRef<HTMLHeadingElement>(null);
  // A link in this panel replaces the panel; keep keyboard focus here instead of losing it to the page.
  const follow = (to: string) => {
    onSelect(to);
    requestAnimationFrame(() => heading.current?.focus());
  };
  useEffect(() => {
    let current = true;
    if (file !== undefined)
      void loadSource(file).then((lines) => {
        if (current && lines) setSource({ file, lines });
      });
    return () => {
      current = false;
    };
  }, [file]);

  if (!node) return <aside className="inspect">Select a file or symbol to inspect it.</aside>;
  const links = (edges: Edge[] | undefined, end: 'from' | 'to', title: string) => {
    if (!edges?.length) return null;
    return (
      <section>
        <h3>{title}</h3>
        <ul data-testid={title}>
          {edges.map((e) => {
            const other = index.byId.get(e[end]);
            return (
              <li key={e.id}>
                <button type="button" onClick={() => follow(e[end])}>
                  {other?.name ?? e[end]}
                </button>{' '}
                <span className="muted">
                  {e.kind}
                  {e.confidence === 'confirmed' ? '' : ` · ${e.confidence}`}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    );
  };
  const lines =
    source && location && source.file === location.file
      ? source.lines.slice(location.startLine - 1, location.endLine)
      : undefined;
  return (
    <aside className="inspect" aria-label="Inspect">
      <h2 data-testid="inspect-name" ref={heading} tabIndex={-1}>
        {node.name}
      </h2>
      <p className="muted">
        {node.kind === 'symbol' ? node.symbolKind : node.kind} · {node.confidence}
        {location ? (
          <>
            {' · '}
            <span data-testid="inspect-location">{where(location)}</span>
          </>
        ) : null}
      </p>
      <section>
        <h3>Evidence</h3>
        <ul data-testid="evidence">
          {node.evidence.map((e, i) => (
            <li key={i}>
              {e.type} · {e.analyzer} · <span className="location">{where(e.location)}</span>
              {e.detail ? ` · ${e.detail}` : ''}
            </li>
          ))}
        </ul>
      </section>
      {links(index.out.get(node.id), 'to', 'Calls and uses')}
      {links(index.in.get(node.id), 'from', 'Called and used by')}
      {lines && location && (
        <section>
          <h3>Source</h3>
          <pre className="source" data-testid="source">
            {lines.map((line, i) => (
              <code key={i} data-line={location.startLine + i}>
                {line}
                {'\n'}
              </code>
            ))}
          </pre>
        </section>
      )}
    </aside>
  );
}
