// Interim map (T-P5-13): files contain their symbols (Cytoscape compound nodes), laid out by
// Cytoscape's own cose. shortcut: replaced by the map view of T-P5-03, which uses the elkjs
// layout and module areas from P4.
import cytoscape, { type Core } from 'cytoscape';
import { useEffect, useRef } from 'react';
import type { Element } from './graphIndex.js';

// cose takes seconds beyond a few thousand nodes; larger graphs get a grid until T-P5-03.
const COSE_LIMIT = 2000;

const STYLE: cytoscape.StylesheetJson = [
  {
    selector: 'node',
    style: {
      label: 'data(label)',
      'font-size': 10,
      'min-zoomed-font-size': 7,
      width: 18,
      height: 18,
      'background-color': '#3b6fb6',
    },
  },
  {
    selector: ':parent',
    style: {
      shape: 'round-rectangle',
      'background-opacity': 0.06,
      'border-width': 1,
      'border-color': '#8a96a8',
      'text-valign': 'top',
    },
  },
  { selector: 'node.class, node.interface', style: { 'background-color': '#7b5ea7' } },
  { selector: 'node:selected', style: { 'border-width': 3, 'border-color': '#e08a00' } },
  {
    selector: 'edge',
    style: {
      width: 1,
      'curve-style': 'straight',
      'target-arrow-shape': 'triangle',
      'arrow-scale': 0.7,
      'line-color': '#9aa5b5',
      'target-arrow-color': '#9aa5b5',
    },
  },
  { selector: 'edge.calls', style: { 'line-color': '#3b6fb6', 'target-arrow-color': '#3b6fb6' } },
  { selector: 'edge.inferred', style: { 'line-style': 'dashed' } },
  { selector: 'edge.imports', style: { opacity: 0.5 } },
];

export function GraphView({
  elements,
  selected,
  onSelect,
}: {
  elements: Element[];
  selected: string | undefined;
  onSelect: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const core = useRef<Core | undefined>(undefined);
  const select = useRef(onSelect);
  select.current = onSelect;

  useEffect(() => {
    const nodes = elements.filter((e) => e.group === 'nodes').length;
    const cy = cytoscape({
      container: container.current,
      elements,
      style: STYLE,
      layout: nodes <= COSE_LIMIT ? { name: 'cose', animate: false } : { name: 'grid' },
      selectionType: 'single',
      boxSelectionEnabled: false,
    });
    cy.on('tap', 'node', (event) => select.current((event.target as cytoscape.NodeSingular).id()));
    core.current = cy;
    // Cytoscape only notices window resizes; the pane also changes size with the panels beside it.
    const observer = new ResizeObserver(() => cy.resize());
    if (container.current) observer.observe(container.current);
    return () => {
      observer.disconnect();
      core.current = undefined;
      cy.destroy();
    };
  }, [elements]);

  useEffect(() => {
    const cy = core.current;
    if (!cy) return;
    cy.nodes(':selected').unselect();
    if (selected === undefined) return;
    const node = cy.getElementById(selected);
    if (node.empty()) return;
    node.select();
    // Zoomed out, a node is a few pixels wide; bring it to at least its drawn size.
    cy.stop(true); // follow the latest selection, not a queue of earlier ones
    cy.animate({ center: { eles: node }, zoom: Math.max(cy.zoom(), 1) }, { duration: 200 });
  }, [selected, elements]);

  return (
    <div
      ref={container}
      className="graph"
      data-testid="graph"
      role="img"
      aria-label="Map of files and symbols; use the list of files to select one"
    />
  );
}
