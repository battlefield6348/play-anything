// Sigma.js (WebGL): no compound nodes, so each file is a larger node plus a box around its
// symbols, drawn on a 2D canvas under the graph after every render (the CR-018 design).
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
  const boxes = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();
  for (const n of graph.nodes) {
    if (!n.parent) continue;
    const b = boxes.get(n.parent) ?? { x0: n.x, y0: -n.y, x1: n.x, y1: -n.y };
    boxes.set(n.parent, {
      x0: Math.min(b.x0, n.x),
      y0: Math.max(b.y0, -n.y),
      x1: Math.max(b.x1, n.x),
      y1: Math.min(b.y1, -n.y),
    });
  }
  const layer = document.createElement('canvas');
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  container.style.position = 'relative';
  container.prepend(layer);
  const sigma = new Sigma(g, container);
  const ctx = layer.getContext('2d')!;
  const drawBoxes = () => {
    const { width: w, height: h } = sigma.getDimensions();
    if (layer.width !== w || layer.height !== h) [layer.width, layer.height] = [w, h];
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    for (const b of boxes.values()) {
      const p = sigma.graphToViewport({ x: b.x0, y: b.y0 });
      const q = sigma.graphToViewport({ x: b.x1, y: b.y1 });
      ctx.rect(p.x - 15, p.y - 15, q.x - p.x + 30, q.y - p.y + 30);
    }
    ctx.fill();
    ctx.stroke();
  };
  sigma.on('afterRender', drawBoxes);
  drawBoxes();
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
