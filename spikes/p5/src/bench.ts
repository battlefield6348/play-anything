// Shared page harness: parse the graph (graph.js holds it as a JSON string), let the page build its renderer, then expose
// window.__ready (ms from navigation start to an interactive first frame) and
// window.__bench(ms) (fps while the camera pans in a circle and zooms 1×–8×, once per frame).
export type GraphJson = {
  nodes: {
    id: string;
    label: string;
    kind: 'file' | 'symbol';
    parent?: string;
    x: number;
    y: number;
  }[];
  edges: { id: string; source: string; target: string; kind: 'imports' | 'calls' }[];
};
/** Sets the view relative to the fitted one: zoom ≥ 1, pan offsets in screen pixels. */
export type View = (zoom: number, dx: number, dy: number) => void;

const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

declare global {
  interface Window {
    __graphJson?: string;
    __ready?: number;
    __error?: string;
    __bench?: (ms: number) => Promise<{ fps: number; p95: number; frames: number }>;
  }
}

export async function run(build: (graph: GraphJson, container: HTMLElement) => View) {
  try {
    const graph = JSON.parse(window.__graphJson!) as GraphJson;
    const container = document.getElementById('graph')!;
    const view = build(graph, container);
    // Interactive: the first frame is on screen and the main thread is free for input.
    await frame();
    await frame();
    await new Promise((resolve) => setTimeout(resolve, 0));
    window.__ready = performance.now();
    window.__bench = async (ms) => {
      const intervals: number[] = [];
      const start = await frame();
      let last = start;
      while (last - start < ms) {
        const phase = ((last - start) / ms) * 2 * Math.PI * 3;
        view(2 ** (1.5 * (1 - Math.cos(phase))), 200 * Math.sin(phase), 200 * Math.cos(phase));
        const now = await frame();
        intervals.push(now - last);
        last = now;
      }
      intervals.sort((a, b) => a - b);
      const p95 = intervals[Math.floor(intervals.length * 0.95)] ?? 0;
      return { fps: (intervals.length * 1000) / (last - start), p95, frames: intervals.length };
    };
  } catch (error) {
    window.__error = String(error);
  }
}
