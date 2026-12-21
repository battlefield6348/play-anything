// Every file and symbol as a list of buttons: the keyboard and screen-reader way to select one.
import { label, type GraphIndex } from './graphIndex.js';

export function Outline({
  index,
  selected,
  onSelect,
}: {
  index: GraphIndex;
  selected: string | undefined;
  onSelect: (id: string) => void;
}) {
  const item = (id: string) => {
    const node = index.byId.get(id)!;
    const children = index.children.get(id) ?? [];
    return (
      <li key={id}>
        <button
          type="button"
          className={id === selected ? 'selected' : undefined}
          aria-current={id === selected ? 'true' : undefined}
          data-id={id}
          onClick={() => onSelect(id)}
        >
          <span className="kind">{node.kind === 'symbol' ? node.symbolKind : node.kind}</span>{' '}
          {label(node)}
        </button>
        {children.length > 0 && <ul>{children.map(item)}</ul>}
      </li>
    );
  };
  return (
    <nav className="outline" aria-label="Files and symbols">
      <ul>{index.roots.map(item)}</ul>
    </nav>
  );
}
