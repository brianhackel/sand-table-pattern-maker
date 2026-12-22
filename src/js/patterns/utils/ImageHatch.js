/**
 * Image preparation and hatching helpers for the Image pattern. Pure
 * functions, no DOM.
 *
 * Grids are row-major arrays (index = j * w + i) of values in [0, 1]. Grid
 * coordinates put pixel centers on integers.
 */

/**
 * Resample a grid to a new size by averaging the source pixels under each
 * destination cell (box filter), so downscaling keeps the overall tone.
 */
export function resample(src, srcW, srcH, dstW, dstH) {
  const out = new Float32Array(dstW * dstH);
  for (let j = 0; j < dstH; j++) {
    const y0 = (j * srcH) / dstH;
    const y1 = ((j + 1) * srcH) / dstH;
    const ja = Math.floor(y0);
    const jb = Math.min(srcH - 1, Math.max(ja, Math.ceil(y1) - 1));
    for (let i = 0; i < dstW; i++) {
      const x0 = (i * srcW) / dstW;
      const x1 = ((i + 1) * srcW) / dstW;
      const ia = Math.floor(x0);
      const ib = Math.min(srcW - 1, Math.max(ia, Math.ceil(x1) - 1));
      let sum = 0;
      let count = 0;
      for (let y = ja; y <= jb; y++) {
        for (let x = ia; x <= ib; x++) {
          sum += src[y * srcW + x];
          count++;
        }
      }
      out[j * dstW + i] = sum / count;
    }
  }
  return out;
}

/**
 * Stretch the values so the darkest 2% maps to 0 and the lightest 2% to 1,
 * which makes dull photos usable without fiddling with the contrast.
 */
export function normalize(values) {
  const sorted = Float32Array.from(values).sort();
  const lo = sorted[Math.floor(0.02 * (sorted.length - 1))];
  const hi = sorted[Math.ceil(0.98 * (sorted.length - 1))];
  if (hi - lo < 1e-3) {
    return Float32Array.from(values);
  }
  return values.map((x) => Math.min(1, Math.max(0, (x - lo) / (hi - lo))));
}

/**
 * Box blur with the given radius in cells (two passes, so it is smooth)
 */
export function blur(values, w, h, radius) {
  let current = Float32Array.from(values);
  if (radius < 1) {
    return current;
  }
  for (let pass = 0; pass < 2; pass++) {
    const horizontal = new Float32Array(w * h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        let sum = 0;
        let count = 0;
        for (let k = -radius; k <= radius; k++) {
          const x = Math.min(w - 1, Math.max(0, i + k));
          sum += current[j * w + x];
          count++;
        }
        horizontal[j * w + i] = sum / count;
      }
    }
    const vertical = new Float32Array(w * h);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        let sum = 0;
        let count = 0;
        for (let k = -radius; k <= radius; k++) {
          const y = Math.min(h - 1, Math.max(0, j + k));
          sum += horizontal[y * w + i];
          count++;
        }
        vertical[j * w + i] = sum / count;
      }
    }
    current = vertical;
  }
  return current;
}

/**
 * Bilinear sample of a grid; zero outside the grid
 */
export function sample(values, w, h, x, y) {
  if (x < -0.5 || y < -0.5 || x > w - 0.5 || y > h - 0.5) {
    return 0;
  }
  const cx = Math.min(w - 1, Math.max(0, x));
  const cy = Math.min(h - 1, Math.max(0, y));
  const i = Math.min(w - 2, Math.floor(cx));
  const j = Math.min(h - 2, Math.floor(cy));
  if (i < 0 || j < 0) {
    return values[Math.floor(cy) * w + Math.floor(cx)];
  }
  const fx = cx - i;
  const fy = cy - j;
  const top = values[j * w + i] * (1 - fx) + values[j * w + i + 1] * fx;
  const bottom = values[(j + 1) * w + i] * (1 - fx) + values[(j + 1) * w + i + 1] * fx;
  return top * (1 - fy) + bottom * fy;
}

/**
 * Straight hatch lines clipped to where the grid is at least "level" dark.
 *
 * Lines are parallel, "spacing" cells apart, at "angle" degrees (y up, like
 * the table). Short gaps are bridged and short runs dropped. Returns an array
 * of [[x0, y0], [x1, y1]] segments in grid coordinates.
 */
export function hatchRuns(values, w, h, { angle, spacing, level, minLength, maxGap, overshoot = 0 }) {
  const theta = (angle * Math.PI) / 180;
  const ux = Math.cos(theta);
  const uy = -Math.sin(theta); // grid rows run downward
  const nx = -uy;
  const ny = ux;

  const corners = [[-0.5, -0.5], [w - 0.5, -0.5], [w - 0.5, h - 0.5], [-0.5, h - 0.5]];
  let oMin = Infinity, oMax = -Infinity, tMin = Infinity, tMax = -Infinity;
  for (const [x, y] of corners) {
    const o = x * nx + y * ny;
    const t = x * ux + y * uy;
    oMin = Math.min(oMin, o);
    oMax = Math.max(oMax, o);
    tMin = Math.min(tMin, t);
    tMax = Math.max(tMax, t);
  }

  const step = 0.5;
  const runs = [];
  for (let k = Math.ceil(oMin / spacing); k <= Math.floor(oMax / spacing); k++) {
    const o = k * spacing;
    let start = null;
    let last = null;
    const close = () => {
      if (start !== null && last - start >= minLength) {
        // Lines poke a little past the shaded area so they cross its outline
        // instead of stopping just short of it
        const t0 = start - overshoot;
        const t1 = last + overshoot;
        runs.push([
          [ux * t0 + nx * o, uy * t0 + ny * o],
          [ux * t1 + nx * o, uy * t1 + ny * o]
        ]);
      }
      start = null;
      last = null;
    };
    for (let t = tMin; t <= tMax; t += step) {
      const dark = sample(values, w, h, ux * t + nx * o, uy * t + ny * o) >= level;
      if (dark) {
        if (start === null) {
          start = t;
        }
        last = t;
      } else if (start !== null && t - last > maxGap) {
        close();
      }
    }
    close();
  }
  return runs;
}
