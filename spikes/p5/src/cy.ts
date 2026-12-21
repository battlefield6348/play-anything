// Cytoscape.js: files are compound parents of their symbols (ADR-0003). ?webgl=1 turns on
// the experimental WebGL renderer.
import cytoscape from 'cytoscape';
import { run } from './bench.ts';

const webgl = new URLSearchParams(location.search).has('webgl');

void run((graph, container) => {
  const cy = cytoscape({
    container,
    elements: [
      ...graph.nodes.map((n) => ({
        group: 'nodes' as const,
        data: { id: n.id, label: n.label, kind: n.kind, ...(n.parent ? { parent: n.parent } : {}) },
        position: { x: n.x, y: n.y },
      })),
      ...graph.edges.map((e) => ({ group: 'edges' as const, data: e })),
    ],
    layout: { name: 'preset', fit: true },
    webgl,
    style: [
      {
        selector: 'node',
        style: {
          width: 20,
          height: 20,
          label: 'data(label)',
          'font-size': 10,
          'min-zoomed-font-size': 8,
        },
      },
      { selector: ':parent', style: { shape: 'round-rectangle', 'background-opacity': 0.1 } },
      {
        selector: 'edge',
        style: {
          width: 1,
          'curve-style': 'straight',
          'target-arrow-shape': 'triangle',
          opacity: 0.5,
        },
      },
    ],
  });
  const zoom = cy.zoom();
  const pan = cy.pan();
  const cx = container.clientWidth / 2;
  const cyy = container.clientHeight / 2;
  return (z, dx, dy) =>
    // Zoom around the screen centre: pan' = c - (c - pan) * z.
    cy.viewport({
      zoom: zoom * z,
      pan: { x: cx - (cx - pan.x) * z + dx, y: cyy - (cyy - pan.y) * z + dy },
    });
});
