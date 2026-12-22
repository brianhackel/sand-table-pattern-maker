/**
 * Contour and polyline helpers for the Image pattern. Pure functions, no DOM.
 *
 * Grids are row-major arrays (index = j * w + i) of values in [0, 1], where
 * "i" runs along x and "j" runs down the rows. Contour points are returned in
 * grid coordinates (pixel centers sit on integers).
 */

/**
 * Douglas-Peucker simplification of an open polyline
 */
export function simplify(points, tolerance) {
  const n = points.length;
  if (n < 3) {
    return points.slice();
  }
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = points[a];
    const dx = points[b][0] - ax;
    const dy = points[b][1] - ay;
    const len2 = dx * dx + dy * dy;
    let maxDist = -1;
    let index = -1;
    for (let i = a + 1; i < b; i++) {
      const px = points[i][0] - ax;
      const py = points[i][1] - ay;
      let t = len2 > 0 ? (px * dx + py * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const ex = px - t * dx;
      const ey = py - t * dy;
      const dist = Math.sqrt(ex * ex + ey * ey);
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }
    if (maxDist > tolerance) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i] === 1);
}

/**
 * Simplify a closed loop (first point not repeated at the end)
 */
export function simplifyLoop(points, tolerance) {
  const closed = points.concat([points[0]]);
  const simple = simplify(closed, tolerance);
  simple.pop();
  return simple;
}

/**
 * Length of a polyline
 */
export function polylineLength(points, closed = false) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  if (closed && points.length > 1) {
    const last = points[points.length - 1];
    total += Math.hypot(points[0][0] - last[0], points[0][1] - last[1]);
  }
  return total;
}

/**
 * Marching squares: trace every closed contour where the grid crosses "level".
 *
 * The grid is treated as surrounded by zeros, so shapes that touch the edge
 * still close. Crossings are interpolated along each cell edge, so contours
 * are smooth instead of stair-stepped. Returns an array of loops; each loop is
 * an array of [x, y] grid coordinates (the first point is not repeated).
 */
export function contourLoops(values, w, h, level) {
  const v = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : values[j * w + i]);
  const inside = (i, j) => (v(i, j) >= level ? 1 : 0);
  const pw = w + 2;

  // Edge ids: "h" edges join (i, j)-(i+1, j); "v" edges join (i, j)-(i, j+1)
  const hId = (i, j) => ((j + 1) * pw + (i + 1)) * 2;
  const vId = (i, j) => ((j + 1) * pw + (i + 1)) * 2 + 1;

  const points = new Map();
  const edgePoint = (id, i, j, horizontal) => {
    if (!points.has(id)) {
      const v1 = v(i, j);
      const v2 = horizontal ? v(i + 1, j) : v(i, j + 1);
      const t = v2 !== v1 ? (level - v1) / (v2 - v1) : 0.5;
      points.set(id, horizontal ? [i + t, j] : [i, j + t]);
    }
    return id;
  };

  const adjacency = new Map();
  const connect = (a, b) => {
    if (!adjacency.has(a)) adjacency.set(a, []);
    if (!adjacency.has(b)) adjacency.set(b, []);
    adjacency.get(a).push(b);
    adjacency.get(b).push(a);
  };

  for (let j = -1; j < h; j++) {
    for (let i = -1; i < w; i++) {
      const code = inside(i, j) * 8 + inside(i + 1, j) * 4 + inside(i + 1, j + 1) * 2 + inside(i, j + 1);
      if (code === 0 || code === 15) {
        continue;
      }
      const T = () => edgePoint(hId(i, j), i, j, true);
      const B = () => edgePoint(hId(i, j + 1), i, j + 1, true);
      const L = () => edgePoint(vId(i, j), i, j, false);
      const R = () => edgePoint(vId(i + 1, j), i + 1, j, false);
      switch (code) {
        case 1: case 14: connect(L(), B()); break;
        case 2: case 13: connect(B(), R()); break;
        case 3: case 12: connect(L(), R()); break;
        case 4: case 11: connect(T(), R()); break;
        case 5: connect(T(), L()); connect(B(), R()); break;
        case 6: case 9: connect(T(), B()); break;
        case 7: case 8: connect(T(), L()); break;
        case 10: connect(T(), R()); connect(L(), B()); break;
      }
    }
  }

  const visited = new Set();
  const loops = [];
  for (const start of adjacency.keys()) {
    if (visited.has(start)) {
      continue;
    }
    const loop = [];
    let current = start;
    while (current !== undefined) {
      visited.add(current);
      loop.push(points.get(current));
      current = adjacency.get(current).find((id) => !visited.has(id));
    }
    loops.push(loop);
  }
  return loops;
}
