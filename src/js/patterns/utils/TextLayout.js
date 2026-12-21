/**
 * Text layout for the "Text" pattern.
 *
 * Works in font units (cap height = 21, baseline at y = 0, +y up) and returns
 * a single continuous path, because the ball never lifts. Pen-ups are handled
 * by retracing already-drawn lines, so connectors are invisible where possible.
 *
 * Glyph data comes from the Hershey single-stroke fonts, see
 * scripts/build-hershey.mjs.
 */

import FONTS from './hersheyFonts.json';

export const CAP_HEIGHT = 21;
const DESCENDER = 12;

export const STYLES = {
  script:  { label: "Cursive Script",          font: "script",  mode: "script" },
  scriptc: { label: "Cursive Script (Fancy)",  font: "scriptc", mode: "script" },
  sans:    { label: "Single-Stroke Sans",      font: "sans",    mode: "line" },
  serif:   { label: "Single-Stroke Serif",     font: "serif",   mode: "line" },
  block:   { label: "Block Letters",           font: "sans",    mode: "block" },
  stencil: { label: "Stencil Letters",         font: "sans",    mode: "stencil" }
};

// Extra space (font units) left between a line's end and the left margin when
// returning to start the next line
const RETURN_MARGIN = 4;

/* ---------- small geometry helpers ---------- */

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function nearestIndex(points, target) {
  // Ties go to the later index so retraces are as short as possible
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < points.length; i++) {
    const d = dist(points[i], target);
    if (d <= bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

function dedupe(points) {
  const out = [];
  for (const p of points) {
    if (out.length === 0 || dist(out[out.length - 1], p) > 1e-9) {
      out.push(p);
    }
  }
  return out;
}

function isClosed(stroke) {
  return stroke.length > 2 && dist(stroke[0], stroke[stroke.length - 1]) < 1e-9;
}

function bounds(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return {
    minX: Math.min(...xs), maxX: Math.max(...xs),
    minY: Math.min(...ys), maxY: Math.max(...ys)
  };
}

/** Rotate a closed loop (first point == last point) so it starts at the vertex nearest `target` */
function rotateLoop(loop, target) {
  const ring = loop.slice(0, -1);
  const k = nearestIndex(ring, target);
  return ring.slice(k).concat(ring.slice(0, k), [ring[k]]);
}

/**
 * Orient a stroke so it begins as close to `target` as possible.
 * Closed strokes are rotated, open strokes are reversed if needed.
 */
function orientStroke(stroke, target) {
  if (isClosed(stroke)) {
    return rotateLoop(stroke, target);
  }
  const reversed = stroke.slice().reverse();
  return dist(stroke[0], target) <= dist(reversed[0], target) ? stroke : reversed;
}

/** Append a retrace from the end of `path` back to vertex k */
function retraceTo(path, k) {
  for (let i = path.length - 2; i >= k; i--) {
    path.push(path[i]);
  }
}

/**
 * Chain strokes into one polyline. Between strokes the line is retraced
 * back to the closest point already drawn, then jumps straight to the next
 * stroke, so the visible new line is as short as possible.
 */
function stitchStrokes(strokes, startTarget) {
  const remaining = strokes.filter((s) => s.length > 0).map((s) => s.slice());
  if (remaining.length === 0) return [];

  // Pick and orient the first stroke
  let firstIndex = 0;
  let first = remaining[0];
  if (startTarget) {
    let bestDist = Infinity;
    remaining.forEach((stroke, i) => {
      const oriented = orientStroke(stroke, startTarget);
      const d = dist(oriented[0], startTarget);
      if (d < bestDist) {
        bestDist = d;
        firstIndex = i;
        first = oriented;
      }
    });
  }
  remaining.splice(firstIndex, 1);
  const path = first.slice();

  while (remaining.length > 0) {
    const end = path[path.length - 1];
    let pick = 0;
    let picked = null;
    let bestDist = Infinity;
    remaining.forEach((stroke, i) => {
      const oriented = orientStroke(stroke, end);
      // Distance to the nearest point already drawn
      const d = dist(oriented[0], path[nearestIndex(path, oriented[0])]);
      if (d < bestDist) {
        bestDist = d;
        pick = i;
        picked = oriented;
      }
    });
    remaining.splice(pick, 1);
    retraceTo(path, nearestIndex(path, picked[0]));
    path.push(...picked);
  }
  return path;
}

/* ---------- line-style glyphs (script, sans, serif) ---------- */

function lineGlyph(glyph, mode) {
  const all = glyph.s.flat();
  const b = bounds(all);

  let path;
  let exitTarget;
  if (mode === "script") {
    // Keep the designed entry stroke. The exit is the rightmost point in the
    // x-height band, which is where the next letter's entry stroke starts.
    path = stitchStrokes(glyph.s, null);
    const band = all.filter((p) => p[1] <= 10);
    const pool = band.length ? band : all;
    exitTarget = pool.reduce((best, p) => (p[0] >= best[0] ? p : best), pool[0]);
  } else {
    // Enter at the bottom left and leave at the bottom right so connectors
    // run along the baseline
    path = stitchStrokes(glyph.s, [b.minX, 0]);
    exitTarget = [b.maxX, 0];
  }
  retraceTo(path, nearestIndex(path, exitTarget));
  return path;
}

/* ---------- block / stencil glyphs ---------- */

// Grid resolution (font units) for tracing block outlines
const CELL = 0.5;

/**
 * Block letters are the outline of the union of all strokes thickened by h.
 * That is found by sampling a distance field on a grid and tracing its zero
 * contour (marching squares), so overlapping strokes merge into one shape and
 * counters (the hole in an O) come out as separate loops.
 */
function traceOutlines(glyph, h, stencil) {

  // Stroke segments (a single point becomes a degenerate segment, i.e. a dot)
  const segments = [];
  for (const stroke of glyph.s) {
    if (stroke.length === 1) {
      segments.push([stroke[0][0], stroke[0][1], stroke[0][0], stroke[0][1]]);
    }
    for (let i = 0; i < stroke.length - 1; i++) {
      segments.push([stroke[i][0], stroke[i][1], stroke[i + 1][0], stroke[i + 1][1]]);
    }
  }

  // Stencil bridges: cut closed shapes open at their top and bottom
  const bridges = [];
  if (stencil) {
    for (const stroke of glyph.s.filter(isClosed)) {
      const ring = stroke.slice(0, -1);
      bridges.push(ring.reduce((a, p) => (p[1] > a[1] ? p : a), ring[0]));
      bridges.push(ring.reduce((a, p) => (p[1] < a[1] ? p : a), ring[0]));
    }
  }
  const bridgeRadius = h * 1.15;

  const b = bounds(glyph.s.flat());
  const pad = h + 2 * CELL;
  const x0 = b.minX - pad;
  const y0 = b.minY - pad;
  const nx = Math.ceil((b.maxX + pad - x0) / CELL) + 2;
  const ny = Math.ceil((b.maxY + pad - y0) / CELL) + 2;

  // Positive inside the thickened strokes
  const field = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * CELL;
      const y = y0 + j * CELL;
      let d = Infinity;
      for (const [ax, ay, bx, by] of segments) {
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy;
        let t = len2 === 0 ? 0 : ((x - ax) * dx + (y - ay) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        d = Math.min(d, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
      }
      let f = h - d;
      for (const bridge of bridges) {
        f = Math.min(f, Math.hypot(x - bridge[0], y - bridge[1]) - bridgeRadius);
      }
      field[j * nx + i] = f;
    }
  }

  // Marching squares. Contour points sit on grid edges, keyed by edge.
  const points = new Map();
  const neighbors = new Map();
  const edge = (kind, i, j) => {
    const key = kind + i + "," + j;
    if (!points.has(key)) {
      const a = field[j * nx + i];
      const bi = kind === "h" ? i + 1 : i;
      const bj = kind === "h" ? j : j + 1;
      const c = field[bj * nx + bi];
      const t = a / (a - c);
      points.set(key, [
        x0 + (i + (kind === "h" ? t : 0)) * CELL,
        y0 + (j + (kind === "v" ? t : 0)) * CELL
      ]);
    }
    return key;
  };
  const link = (p, q) => {
    if (!neighbors.has(p)) neighbors.set(p, []);
    if (!neighbors.has(q)) neighbors.set(q, []);
    neighbors.get(p).push(q);
    neighbors.get(q).push(p);
  };

  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const tl = field[j * nx + i] > 0;
      const tr = field[j * nx + i + 1] > 0;
      const br = field[(j + 1) * nx + i + 1] > 0;
      const bl = field[(j + 1) * nx + i] > 0;
      const index = (tl ? 8 : 0) | (tr ? 4 : 0) | (br ? 2 : 0) | (bl ? 1 : 0);
      if (index === 0 || index === 15) continue;

      const top = () => edge("h", i, j);
      const bottom = () => edge("h", i, j + 1);
      const left = () => edge("v", i, j);
      const right = () => edge("v", i + 1, j);

      switch (index) {
        case 1: case 14: link(left(), bottom()); break;
        case 2: case 13: link(bottom(), right()); break;
        case 3: case 12: link(left(), right()); break;
        case 4: case 11: link(top(), right()); break;
        case 6: case 9: link(top(), bottom()); break;
        case 7: case 8: link(top(), left()); break;
        case 5: link(top(), right()); link(left(), bottom()); break;
        case 10: link(top(), left()); link(bottom(), right()); break;
      }
    }
  }

  // Walk the links into closed loops
  const visited = new Set();
  const loops = [];
  for (const start of neighbors.keys()) {
    if (visited.has(start)) continue;
    const loop = [];
    let current = start;
    while (current && !visited.has(current)) {
      visited.add(current);
      loop.push(points.get(current));
      current = neighbors.get(current).find((k) => !visited.has(k));
    }
    if (loop.length > 2) {
      loop.push(loop[0]);
      loops.push(simplifyLoop(loop, 0.08));
    }
  }
  return loops;
}

/** Douglas-Peucker on an open polyline */
function simplifyLine(points, epsilon) {
  if (points.length < 3) return points;
  const a = points[0];
  const z = points[points.length - 1];
  let index = 0;
  let max = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const dx = z[0] - a[0];
    const dy = z[1] - a[1];
    const len = Math.hypot(dx, dy);
    const d = len === 0
      ? dist(points[i], a)
      : Math.abs(dy * (points[i][0] - a[0]) - dx * (points[i][1] - a[1])) / len;
    if (d > max) {
      max = d;
      index = i;
    }
  }
  if (max <= epsilon) return [a, z];
  const left = simplifyLine(points.slice(0, index + 1), epsilon);
  const right = simplifyLine(points.slice(index), epsilon);
  return left.slice(0, -1).concat(right);
}

/** Simplify a closed loop (first == last) by splitting it in half first */
function simplifyLoop(loop, epsilon) {
  const mid = Math.floor(loop.length / 2);
  const first = simplifyLine(loop.slice(0, mid + 1), epsilon);
  const second = simplifyLine(loop.slice(mid), epsilon);
  return first.slice(0, -1).concat(second);
}

function signedArea(loop) {
  let area = 0;
  for (let i = 0; i < loop.length - 1; i++) {
    area += loop[i][0] * loop[i + 1][1] - loop[i + 1][0] * loop[i][1];
  }
  return Math.abs(area / 2);
}

function pointInLoop(point, loop) {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [xi, yi] = loop[i];
    const [xj, yj] = loop[j];
    if ((yi > point[1]) !== (yj > point[1]) &&
        point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Block letters: trace every outline. Each shape is entered at the "rail" just
 * below the baseline, so connectors between letters run along the bottom, and
 * its counters are drawn by stepping in and back out along the same line.
 * Stencil letters are cut open at bridges.
 */
function blockGlyph(glyph, h, stencil) {
  const loops = traceOutlines(glyph, h, stencil);
  const b = bounds(glyph.s.flat());
  const rail = [(b.minX + b.maxX) / 2, -h];

  // Loops nested an odd number of times are counters (holes)
  const info = loops.map((loop, i) => ({
    loop,
    area: signedArea(loop),
    containers: loops
      .map((other, k) => k)
      .filter((k) => k !== i && pointInLoop(loop[0], loops[k]))
  }));
  const outers = info.filter((l) => l.containers.length % 2 === 0);
  const holes = info.filter((l) => l.containers.length % 2 === 1);

  const starts = outers
    .map((o) => ({ ...o, ring: rotateLoop(o.loop, rail) }))
    .sort((p, q) => p.ring[0][0] - q.ring[0][0]);

  const path = [];
  for (const outer of starts) {
    path.push(...outer.ring);
    const origin = outer.ring[0];

    // Counters belong to the smallest outer shape that contains them
    const mine = holes.filter((hole) => {
      const parents = hole.containers.filter((k) => info[k].containers.length % 2 === 0);
      const parent = parents.sort((p, q) => info[p].area - info[q].area)[0];
      return info[parent] === outer || info[parent].loop === outer.loop;
    });
    for (const hole of mine) {
      path.push(...rotateLoop(hole.loop, origin), origin);
    }
  }
  return path;
}

/* ---------- layout ---------- */

function getGlyph(font, ch) {
  return font.glyphs[ch] || font.glyphs["?"];
}

/**
 * Chaikin corner cutting that leaves sharp corners (and the ends) alone
 */
export function smoothPath(path, iterations) {
  const p = dedupe(path);
  if (!iterations || p.length < 3) return p;

  const chaikin = (run) => {
    let pts = run;
    for (let it = 0; it < iterations; it++) {
      const next = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
        next.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
      }
      next.push(pts[pts.length - 1]);
      pts = next;
    }
    return pts;
  };

  const out = [];
  let run = [p[0]];
  for (let i = 1; i < p.length; i++) {
    run.push(p[i]);
    if (i < p.length - 1) {
      const a = [p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]];
      const c = [p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]];
      const cos = (a[0] * c[0] + a[1] * c[1]) / ((Math.hypot(...a) * Math.hypot(...c)) || 1);
      if (cos < 0.3) {
        const smoothed = chaikin(run);
        out.push(...(out.length ? smoothed.slice(1) : smoothed));
        run = [p[i]];
      }
    }
  }
  const smoothed = chaikin(run);
  out.push(...(out.length ? smoothed.slice(1) : smoothed));
  return out;
}

/**
 * Build the text path.
 *
 * @param {string} text
 * @param {object} opts
 *   style        key of STYLES
 *   align        "left" | "center" | "right"
 *   tracking     extra space between letters, font units (can be negative)
 *   lineSpacing  multiplier of the default line pitch
 *   thickness    stroke width for block/stencil as a fraction of cap height
 *   smoothing    Chaikin iterations (0 = off)
 * @returns {number[][]} path in font units, +y up, not yet centered
 */
export function buildTextPath(text, opts) {
  const style = STYLES[opts.style] || STYLES.script;
  const font = FONTS[style.font];
  const outlined = style.mode === "block" || style.mode === "stencil";
  const h = outlined ? (opts.thickness * CAP_HEIGHT) / 2 : 0;

  const spaceWidth = style.mode === "script" ? 12 : 16;
  const lines = text.replace(/\r/g, "").replace(/\t/g, "    ").split("\n");

  // Cache glyph paths for this call
  const cache = {};
  const glyphPath = (ch) => {
    if (!cache[ch]) {
      const glyph = getGlyph(font, ch);
      cache[ch] = outlined
        ? blockGlyph(glyph, h, style.mode === "stencil")
        : lineGlyph(glyph, style.mode);
    }
    return cache[ch];
  };

  // Lay out each line: glyph paths positioned along x, starting at 0
  const laid = lines.map((line) => {
    const points = [];
    let x = h;
    for (const ch of line) {
      if (ch === " ") {
        x += spaceWidth + opts.tracking;
        continue;
      }
      const glyph = getGlyph(font, ch);
      for (const pt of glyphPath(ch)) {
        points.push([pt[0] + x, pt[1]]);
      }
      x += glyph.w + opts.tracking + 2 * h;
    }
    // Trailing tracking/bearing isn't part of the visible width
    return { points, width: Math.max(0, x - opts.tracking - h) };
  });

  const blockWidth = Math.max(...laid.map((l) => l.width));
  const pitch = (CAP_HEIGHT + DESCENDER) * 1.25 * opts.lineSpacing + 2 * h;

  // Assemble lines into one continuous path
  const path = [];
  let previousExit = null;
  laid.forEach((line, i) => {
    if (line.points.length === 0) return;

    let dx = 0;
    if (opts.align === "center") dx = (blockWidth - line.width) / 2;
    if (opts.align === "right") dx = blockWidth - line.width;
    const baseline = -i * pitch;
    const points = line.points.map((p) => [p[0] + dx, p[1] + baseline]);

    if (previousExit) {
      // Return to the left margin in the gap below the previous line
      const gapY = previousExit.baseline - (pitch + DESCENDER - CAP_HEIGHT) / 2 - h;
      const leftX = -RETURN_MARGIN;
      path.push(
        [previousExit.point[0] + RETURN_MARGIN, gapY],
        [leftX, gapY],
        [leftX, points[0][1]]
      );
    }
    path.push(...points);
    previousExit = { point: points[points.length - 1], baseline };
  });

  if (path.length === 0) return [[0, 0]];
  return smoothPath(path, opts.smoothing);
}

/** Bounding box helper for centering and fitting */
export function pathBounds(path) {
  return bounds(path);
}
