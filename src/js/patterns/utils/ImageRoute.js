/**
 * Join separate strokes into one continuous path for the Image pattern.
 *
 * The ball can't lift, so every move between strokes leaves a groove. This
 * keeps a network of everything drawn so far and, to get from one stroke to
 * the next, walks back along existing grooves wherever it can (they are
 * already there, so the walk is invisible). Only the short last hop onto the
 * next stroke is a new line. The next stroke is the one that is cheapest to
 * reach that way, which also keeps nearby strokes together.
 *
 * Pure functions, no DOM. Points are [x, y] in table units.
 */

import { simplify } from './ImageContours.js';

class MinHeap {
  constructor() {
    this.items = [];
  }
  get size() {
    return this.items.length;
  }
  push(priority, value) {
    const items = this.items;
    items.push([priority, value]);
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (items[parent][0] <= items[i][0]) break;
      [items[parent], items[i]] = [items[i], items[parent]];
      i = parent;
    }
  }
  pop() {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (items.length) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < items.length && items[l][0] < items[m][0]) m = l;
        if (r < items.length && items[r][0] < items[m][0]) m = r;
        if (m === i) break;
        [items[m], items[i]] = [items[i], items[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * Route strokes into a single path.
 *
 * strokes: array of { points: [[x, y], ...], closed: boolean }. A closed
 *   stroke is a loop (first point not repeated) and may be entered anywhere.
 * options.lat: spacing of the network nodes (about a quarter of the ball)
 * options.hopPenalty: how much worse a new visible line is than walking along
 *   an existing groove, per unit length
 * options.start: [x, y] the first stroke should be near
 */
export function routeStrokes(strokes, { lat, hopPenalty = 6, start = [0, 0] }) {
  const nodes = []; // { x, y }
  const adjacency = []; // per node: [[neighbor, weight], ...]
  const cells = new Map();
  const cellKey = (cx, cy) => (cx + 8192) * 16384 + (cy + 8192);
  const cellOf = (x, y) => [Math.floor(x / lat), Math.floor(y / lat)];

  // Entry points: where each stroke can be joined from
  const candidates = [];
  strokes.forEach((stroke, strokeIndex) => {
    const pts = stroke.points;
    if (stroke.closed) {
      const every = Math.max(1, Math.floor(pts.length / 24));
      for (let i = 0; i < pts.length; i += every) {
        candidates.push({ strokeIndex, index: i, x: pts[i][0], y: pts[i][1], node: -1, dist2: Infinity });
      }
    } else {
      const n = pts.length - 1;
      candidates.push({ strokeIndex, index: 0, x: pts[0][0], y: pts[0][1], node: -1, dist2: Infinity });
      candidates.push({ strokeIndex, index: n, x: pts[n][0], y: pts[n][1], node: -1, dist2: Infinity });
    }
  });
  const done = new Array(strokes.length).fill(false);

  // The points of a stroke in drawing order, entered at a candidate
  const strokeFrom = (stroke, index) => {
    const pts = stroke.points;
    if (stroke.closed) {
      return pts.slice(index).concat(pts.slice(0, index), [pts[index]]);
    }
    return index === 0 ? pts.slice() : pts.slice().reverse();
  };

  const addNode = (x, y) => {
    const id = nodes.length;
    nodes.push({ x, y });
    adjacency.push([]);
    const [cx, cy] = cellOf(x, y);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const other = cells.get(cellKey(cx + dx, cy + dy));
        if (other !== undefined) {
          const weight = Math.hypot(nodes[other].x - x, nodes[other].y - y);
          adjacency[id].push([other, weight]);
          adjacency[other].push([id, weight]);
        }
      }
    }
    cells.set(cellKey(cx, cy), id);
    for (const cand of candidates) {
      if (!done[cand.strokeIndex]) {
        const d2 = (cand.x - x) ** 2 + (cand.y - y) ** 2;
        if (d2 < cand.dist2) {
          cand.dist2 = d2;
          cand.node = id;
        }
      }
    }
  };

  // Add a drawn stroke to the network, with nodes at most one cell apart
  const addToNetwork = (pts) => {
    const touch = (x, y) => {
      const [cx, cy] = cellOf(x, y);
      if (!cells.has(cellKey(cx, cy))) {
        addNode(x, y);
      }
    };
    touch(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (0.8 * lat)));
      for (let s = 1; s <= steps; s++) {
        touch(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps);
      }
    }
  };

  const nodeAt = (x, y) => {
    const [cx, cy] = cellOf(x, y);
    return cells.get(cellKey(cx, cy));
  };

  const shortestPaths = (source) => {
    const dist = new Float64Array(nodes.length).fill(Infinity);
    const previous = new Int32Array(nodes.length).fill(-1);
    const heap = new MinHeap();
    dist[source] = 0;
    heap.push(0, source);
    while (heap.size) {
      const [d, u] = heap.pop();
      if (d > dist[u]) continue;
      for (const [v, w] of adjacency[u]) {
        const nd = d + w;
        if (nd < dist[v]) {
          dist[v] = nd;
          previous[v] = u;
          heap.push(nd, v);
        }
      }
    }
    return { dist, previous };
  };

  // First stroke: the one whose entry point is nearest the start
  let first = null;
  let firstDist = Infinity;
  for (const cand of candidates) {
    const d = Math.hypot(cand.x - start[0], cand.y - start[1]);
    if (d < firstDist) {
      firstDist = d;
      first = cand;
    }
  }
  if (!first) {
    return [];
  }

  let path = strokeFrom(strokes[first.strokeIndex], first.index);
  done[first.strokeIndex] = true;
  addToNetwork(path);
  let current = path[path.length - 1];
  let remaining = strokes.length - 1;

  while (remaining > 0) {
    const { dist, previous } = shortestPaths(nodeAt(current[0], current[1]));

    let best = null;
    let bestCost = Infinity;
    for (const cand of candidates) {
      if (done[cand.strokeIndex] || cand.node < 0) continue;
      const cost = dist[cand.node] + hopPenalty * Math.sqrt(cand.dist2);
      if (cost < bestCost) {
        bestCost = cost;
        best = cand;
      }
    }
    if (!best) {
      break;
    }

    // Walk back along existing grooves to the node nearest the next stroke
    const walk = [];
    for (let n = best.node; n !== -1; n = previous[n]) {
      walk.push([nodes[n].x, nodes[n].y]);
    }
    walk.reverse();
    walk[0] = current;
    const travel = simplify(walk, 0.3 * lat);
    travel.shift();

    const points = strokeFrom(strokes[best.strokeIndex], best.index);
    path = path.concat(travel, points);
    done[best.strokeIndex] = true;
    addToNetwork(points);
    current = points[points.length - 1];
    remaining--;
  }

  return path;
}
