// Interim map layout (T-P5-13): each file is a box around its symbols, boxes in path order, packed
// in rows so that none overlap. T-P5-03 replaces it with the coordinates P4 writes in the graph.
import { label, type GraphIndex } from './graphIndex.js';

const CHAR = 6.5; // widest average at the map's 10 px font
const LEAF_HEIGHT = 48;
const PAD = 16; // more than Cytoscape's own padding around the children (10)
const HEADER = 20; // the box's label, drawn above it
const GAP = 16;

export interface Position {
  x: number;
  y: number;
}
interface Box {
  w: number;
  h: number;
  /** Centers of the symbols inside, relative to the box's top left corner. */
  at: [string, Position][];
}

/** Label width; CJK and other non-Latin characters count as two. String(): a hand-edited graph may
 * have a name that is not text, and one NaN would put every box in the same place. */
const textWidth = (text: string) => String(text).replace(/[^ -ÿ]/g, 'xx').length * CHAR;

/** Rows of boxes, left to right, about as wide as they are high. */
function pack(boxes: Box[]): Box {
  const area = boxes.reduce((sum, b) => sum + (b.w + GAP) * (b.h + GAP), 0);
  const width = boxes.reduce((max, b) => Math.max(max, b.w), Math.sqrt(area) * 1.2);
  const out: Box = { w: 0, h: 0, at: [] };
  let x = 0;
  let y = 0;
  for (const box of boxes) {
    if (x > 0 && x + box.w > width) {
      x = 0;
      y = out.h + GAP;
    }
    for (const [id, p] of box.at) out.at.push([id, { x: x + p.x, y: y + p.y }]);
    out.w = Math.max(out.w, x + box.w);
    out.h = Math.max(out.h, y + box.h);
    x += box.w + GAP;
  }
  return out;
}

/** Positions of the nodes without children; Cytoscape sizes the boxes around them. */
export function packLayout(index: GraphIndex): Map<string, Position> {
  const box = (id: string): Box => {
    const text = textWidth(label(index.byId.get(id)!));
    const children = index.children.get(id);
    if (!children) {
      const w = Math.max(40, text);
      return { w, h: LEAF_HEIGHT, at: [[id, { x: w / 2, y: 30 }]] };
    }
    const inner = pack(children.map(box));
    const w = Math.max(inner.w + 2 * PAD, text);
    const left = (w - inner.w) / 2; // centered, as Cytoscape centers the label on the children
    return {
      w,
      h: inner.h + HEADER + 2 * PAD,
      at: inner.at.map(([leaf, p]) => [leaf, { x: left + p.x, y: HEADER + PAD + p.y }]),
    };
  };
  return new Map(pack(index.roots.map(box)).at);
}
