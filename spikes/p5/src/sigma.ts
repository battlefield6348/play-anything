// Sigma.js (WebGL): no compound nodes, so files are plain, larger nodes.
import { DirectedGraph } from 'graphology';
import Sigma from 'sigma';
import { run } from './bench.ts';

void run((graph, container) => {
  const g = new DirectedGraph();
  for (const n of graph.nodes)
    g.addNode(n.id, {
      label: n.label,
      x: n.x,
      y: -n.y,
      size: n.kind === 'file' ? 8 : 3,
      color: n.kind === 'file' ? '#888' : '#36c',
    });
  for (const e of graph.edges)
    g.addDirectedEdgeWithKey(e.id, e.source, e.target, { type: 'arrow', size: 1 });
  const sigma = new Sigma(g, container);
  const camera = sigma.getCamera();
  const base = camera.getState();
  const { width, height } = sigma.getDimensions();
  return (z, dx, dy) =>
    // Camera units: the fitted graph spans 1 at ratio 1; screen pixels scale by ratio / min(w, h).
    camera.setState({
      ratio: base.ratio / z,
      x: base.x - (dx * base.ratio) / z / Math.min(width, height),
      y: base.y + (dy * base.ratio) / z / Math.min(width, height),
    });
});
