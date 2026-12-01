/**
 * Karesansui (Japanese rock garden) pattern.
 *
 * Up to three irregular, seeded "islands" are filled with nested inward
 * contours, then raked with outward offset contours ("waves") of their union.
 * Where the growing waves meet they merge instead of overlapping, and a seam
 * is drawn once along the equidistant line between neighbouring islands.
 *
 * All the contours are chained into a single continuous path (nearest
 * neighbour), so the ball draws everything in one go. The short straight
 * links between contours are unavoidable with one ball.
 */

const TAU = Math.PI * 2;
const GRID_STEP = 1.5;
const MARGIN = 5;

// Where each island may sit, as fractions of the table width and height
const SLOTS = [
  { x0: 0.097, x1: 0.237, y0: 0.159, y1: 0.841 },
  { x0: 0.427, x1: 0.563, y0: 0.136, y1: 0.864 },
  { x0: 0.757, x1: 0.903, y0: 0.145, y1: 0.841 }
];

// Which slots are used for a given island count
const SLOT_ORDER = { 1: [1], 2: [0, 2], 3: [0, 1, 2] };

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

class Karesansui {

  constructor(env) {
    this.key = "karesansui";
    this.name = "Karesansui";
    this.env = env;
    this.width = env.table.x.max - env.table.x.min;
    this.height = env.table.y.max - env.table.y.min;

    this.config = {
      "seed": {
        "name": "Seed",
        "value": null,
        "input": {
          "type": "createSlider",
          "params": [1, 999, 1, 1],
          "class": "slider",
          "displayValue": true
        }
      },
      "islands": {
        "name": "Islands",
        "value": null,
        "input": {
          "type": "createSlider",
          "params": [1, 3, 3, 1],
          "class": "slider",
          "displayValue": true
        }
      },
      "fillSpacing": {
        "name": "Island Fill Spacing",
        "value": null,
        "input": {
          "type": "createSlider",
          "params": [1, 8, 2.4, 0.1],
          "class": "slider",
          "displayValue": true
        }
      },
      "waveSpacing": {
        "name": "Wave Spacing",
        "value": null,
        "input": {
          "type": "createSlider",
          "params": [2, 20, 5, 0.5],
          "class": "slider",
          "displayValue": true
        }
      },
      "maxWave": {
        "name": "Wave Extent",
        "value": null,
        "input": {
          "type": "createSlider",
          "params": [10, 250, 112, 1],
          "class": "slider",
          "displayValue": true
        }
      },
      "reverse": {
        "name": "Reverse",
        "value": null,
        "input": {
          "type": "createCheckbox",
          "attributes": [{
            "type": "checkbox",
            "checked": null
          }],
          "params": [0, 1, 0],
          "displayValue": false
        }
      }
    };

    this.path = [];
  }

  draw() {

    // Update object
    this.config.seed.value = parseInt(document.querySelector('#pattern-controls > div:nth-child(1) > input').value);
    this.config.islands.value = parseInt(document.querySelector('#pattern-controls > div:nth-child(2) > input').value);
    this.config.fillSpacing.value = parseFloat(document.querySelector('#pattern-controls > div:nth-child(3) > input').value);
    this.config.waveSpacing.value = parseFloat(document.querySelector('#pattern-controls > div:nth-child(4) > input').value);
    this.config.maxWave.value = parseInt(document.querySelector('#pattern-controls > div:nth-child(5) > input').value);

    // Display selected values
    document.querySelector('#pattern-controls > div.pattern-control:nth-child(1) > span').innerHTML = this.config.seed.value;
    document.querySelector('#pattern-controls > div.pattern-control:nth-child(2) > span').innerHTML = this.config.islands.value;
    document.querySelector('#pattern-controls > div.pattern-control:nth-child(3) > span').innerHTML = this.config.fillSpacing.value + ' mm';
    document.querySelector('#pattern-controls > div.pattern-control:nth-child(4) > span').innerHTML = this.config.waveSpacing.value + ' mm';
    document.querySelector('#pattern-controls > div.pattern-control:nth-child(5) > span').innerHTML = this.config.maxWave.value + ' mm';

    this.path = this.calc(
      this.config.seed.value,
      this.config.islands.value,
      this.config.fillSpacing.value,
      this.config.waveSpacing.value,
      this.config.maxWave.value
    );

    return this.path;
  }

  /**
   * Calculate the pattern as one continuous path of [x, y] points,
   * centered on (0, 0).
   **/
  calc(seed, islandCount, fillSpacing, waveSpacing, maxWave) {
    const rng = mulberry32(seed);
    const islands = this.makeIslands(islandCount, rng);

    const step = GRID_STEP;
    const nx = Math.floor(this.width / step);
    const ny = Math.floor(this.height / step);
    const margin = Math.ceil(MARGIN / step);
    const geometry = { nx, ny, step, mx: margin, my: margin };

    // Signed distance to each island, and to their union
    const fields = islands.map((island) => this.buildField(nx, ny, step, (x, y) => this.signedDistance(x, y, island)));
    const union = this.buildField(nx, ny, step, (x, y, i, j) => {
      let d = Infinity;
      for (const field of fields) d = Math.min(d, field[j][i]);
      return d;
    });

    const lines = [];

    // Inward contours make each island solid with closely spaced ball paths
    islands.forEach((island, k) => {
      const maxDepth = Math.max(0, island.ry * 0.84);
      for (let depth = fillSpacing; depth < maxDepth; depth += fillSpacing) {
        lines.push(...this.contours(fields[k], -depth, geometry));
      }
      lines.push(...this.contours(fields[k], 0, geometry));
    });

    // Offsets of the union merge naturally where the islands' waves meet
    for (let offset = waveSpacing / 2; offset <= maxWave; offset += waveSpacing) {
      lines.push(...this.contours(union, offset, geometry));
    }

    // The seam is the equidistant line between each pair of islands
    for (let a = 0; a < islands.length; a += 1) {
      for (let b = a + 1; b < islands.length; b += 1) {
        const c = islands.findIndex((_, k) => k !== a && k !== b);
        const difference = this.buildField(nx, ny, step, (x, y, i, j) => fields[a][j][i] - fields[b][j][i]);
        const accept = (x, y) => {
          const va = this.sampleField(fields[a], x, y, geometry);
          const vb = this.sampleField(fields[b], x, y, geometry);
          if (va < 0 || vb < 0 || Math.abs(va - vb) > step * 1.7) return false;
          if (c < 0) return true;
          return Math.max(va, vb) <= this.sampleField(fields[c], x, y, geometry) + step * 2;
        };
        lines.push(...this.contours(difference, 0, geometry, accept));
      }
    }

    // Chain everything into one path and move it so (0, 0) is the table center
    return this.chain(lines).map((p) => [p.x - this.width / 2, p.y - this.height / 2]);
  }

  buildField(nx, ny, step, fn) {
    const field = new Array(ny + 1);
    for (let j = 0; j <= ny; j += 1) {
      const row = new Float32Array(nx + 1);
      for (let i = 0; i <= nx; i += 1) row[i] = fn(i * step, j * step, i, j);
      field[j] = row;
    }
    return field;
  }

  makeIslands(count, rng) {
    const W = this.width;
    const H = this.height;
    const slots = SLOT_ORDER[clamp(count, 1, 3)];
    const islands = [];
    for (const slotIndex of slots) {
      const slot = SLOTS[slotIndex];
      const island = {
        rx: 28 + rng() * 10,
        ry: 19 + rng() * 9,
        phase: rng() * TAU,
        h3: 0.07 + rng() * 0.09,
        h4: 0.025 + rng() * 0.055,
        h5: 0.025 + rng() * 0.05,
        tilt: (rng() - 0.5) * 0.55
      };
      const place = () => {
        island.cx = clamp(
          (slot.x0 + rng() * (slot.x1 - slot.x0)) * W,
          island.rx + MARGIN + 1, W - island.rx - MARGIN - 1
        );
        island.cy = clamp(
          (slot.y0 + rng() * (slot.y1 - slot.y0)) * H,
          island.ry + MARGIN + 1, H - island.ry - MARGIN - 1
        );
      };
      place();
      // Keep a natural but readable gap between the islands
      for (let attempt = 0; attempt < 40 && islands.some((o) => distance(island, o) < o.rx + island.rx + 12); attempt += 1) {
        place();
      }
      islands.push(island);
    }
    return islands;
  }

  signedDistance(x, y, island) {
    const dx = x - island.cx;
    const dy = y - island.cy;
    const ct = Math.cos(island.tilt);
    const st = Math.sin(island.tilt);
    const u = (dx * ct + dy * st) / island.rx;
    const v = (-dx * st + dy * ct) / island.ry;
    const rho = Math.hypot(u, v);
    const angle = Math.atan2(v, u);
    const r = 1
      + island.h3 * Math.sin(3 * angle + island.phase)
      + island.h4 * Math.cos(4 * angle - island.phase * 0.7)
      + island.h5 * Math.sin(5 * angle + island.phase * 1.3);
    const scale = Math.hypot(island.rx * Math.cos(angle), island.ry * Math.sin(angle));
    return (rho - r) * scale;
  }

  sampleField(field, x, y, geometry) {
    const i = clamp(Math.round(x / geometry.step), 0, geometry.nx);
    const j = clamp(Math.round(y / geometry.step), 0, geometry.ny);
    return field[j][i];
  }

  /**
   * Marching squares: lines of constant value `level` in a field, as arrays of
   * {x, y} points (with `closed` set for loops). `accept(x, y)` can filter segments.
   **/
  contours(field, level, geometry, accept = null) {
    const segments = [];
    const { nx, ny, step, mx, my } = geometry;
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0]];
    for (let j = my; j < ny - my; j += 1) {
      const y = j * step;
      const row0 = field[j];
      const row1 = field[j + 1];
      for (let i = mx; i < nx - mx; i += 1) {
        const x = i * step;
        const values = [row0[i], row0[i + 1], row1[i + 1], row1[i]];
        const corners = [
          { x, y }, { x: x + step, y },
          { x: x + step, y: y + step }, { x, y: y + step }
        ];
        const hits = [];
        for (let edge = 0; edge < 4; edge += 1) {
          const [a, b] = edges[edge];
          const va = values[a];
          const vb = values[b];
          if ((va < level && vb >= level) || (vb < level && va >= level)) {
            const t = (level - va) / (vb - va);
            hits.push([edge, {
              x: corners[a].x + t * (corners[b].x - corners[a].x),
              y: corners[a].y + t * (corners[b].y - corners[a].y)
            }]);
          }
        }
        let pairs = [];
        if (hits.length === 2) {
          pairs = [[hits[0][1], hits[1][1]]];
        } else if (hits.length === 4) {
          const byEdge = new Map(hits);
          const center = (values[0] + values[1] + values[2] + values[3]) / 4;
          const edgePairs = center >= level ? [[0, 1], [2, 3]] : [[0, 3], [1, 2]];
          pairs = edgePairs.map(([a, b]) => [byEdge.get(a), byEdge.get(b)]);
        }
        for (const [a, b] of pairs) {
          if (!accept || accept((a.x + b.x) / 2, (a.y + b.y) / 2)) segments.push([a, b]);
        }
      }
    }
    return this.stitch(segments);
  }

  /**
   * Join contour segments end to end into polylines
   **/
  stitch(segments) {
    const key = (p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
    const adjacency = new Map();
    const pointByKey = new Map();
    segments.forEach(([a, b], index) => {
      const ka = key(a);
      const kb = key(b);
      if (ka === kb) return;
      pointByKey.set(ka, a);
      pointByKey.set(kb, b);
      if (!adjacency.has(ka)) adjacency.set(ka, []);
      if (!adjacency.has(kb)) adjacency.set(kb, []);
      adjacency.get(ka).push([index, kb]);
      adjacency.get(kb).push([index, ka]);
    });

    const used = new Set();
    const lines = [];
    // Open lines must start at their ends, so try those first
    const starts = [...adjacency.entries()].filter(([, e]) => e.length !== 2).map(([k]) => k);
    starts.push(...adjacency.keys());
    for (const start of starts) {
      if (!adjacency.get(start).some(([index]) => !used.has(index))) continue;
      const points = [pointByKey.get(start)];
      let current = start;
      while (true) {
        const next = adjacency.get(current).find(([index]) => !used.has(index));
        if (!next) break;
        used.add(next[0]);
        points.push(pointByKey.get(next[1]));
        current = next[1];
        if (current === start) break;
      }
      if (points.length > 3) {
        lines.push({
          points: this.simplify(points, 0.18),
          closed: key(points[0]) === key(points[points.length - 1])
        });
      }
    }
    return lines;
  }

  /**
   * Drop points that are within `tolerance` of the line through their neighbours
   **/
  simplify(points, tolerance) {
    if (points.length < 5) return points;
    const output = [points[0]];
    for (let i = 1; i < points.length - 1; i += 1) {
      const a = output[output.length - 1];
      const b = points[i];
      const c = points[i + 1];
      const chord = Math.hypot(c.x - a.x, c.y - a.y);
      const area2 = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
      if (chord === 0 || area2 / chord > tolerance) output.push(b);
    }
    output.push(points[points.length - 1]);
    return output;
  }

  /**
   * Order the lines greedily (always continue with the nearest remaining
   * line, entering a loop at its closest point or an open line at its closer
   * end) and join them into one {x, y} point list.
   **/
  chain(lines) {
    const remaining = lines.filter((line) => line.points.length > 1);
    const result = [];
    if (remaining.length === 0) return result;

    result.push(...remaining.shift().points);

    while (remaining.length) {
      const tail = result[result.length - 1];
      let best = { d: Infinity, index: 0, at: 0 };
      remaining.forEach((line, index) => {
        const pts = line.points;
        if (line.closed) {
          for (let k = 0; k < pts.length; k += 1) {
            const d = distance(tail, pts[k]);
            if (d < best.d) best = { d, index, at: k };
          }
        } else {
          const dStart = distance(tail, pts[0]);
          const dEnd = distance(tail, pts[pts.length - 1]);
          if (dStart < best.d) best = { d: dStart, index, at: 0 };
          if (dEnd < best.d) best = { d: dEnd, index, at: pts.length - 1 };
        }
      });

      const line = remaining.splice(best.index, 1)[0];
      let pts = line.points;
      if (line.closed) {
        // Rotate so the loop starts at its entry point, then come back to it
        const body = pts.slice(0, -1);
        pts = body.slice(best.at).concat(body.slice(0, best.at), [body[best.at]]);
      } else if (best.at !== 0) {
        pts = pts.slice().reverse();
      }
      result.push(...pts);
    }

    return result;
  }
}

export default Karesansui;
