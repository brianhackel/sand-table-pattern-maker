/**
 * Helpers that keep a path on the table.
 *
 * Paths are arrays of [x, y] points in table units, centered on (0, 0). The
 * reachable area is the table rectangle (no safety margin).
 */

/**
 * Reachable area of the table, centered on (0, 0)
 */
export function tableBounds(env) {
  const width = env.table.x.max - env.table.x.min;
  const height = env.table.y.max - env.table.y.min;
  return {
    minX: -width / 2,
    maxX: env.table.x.max / 2,
    minY: -height / 2,
    maxY: env.table.y.max / 2
  };
}

/**
 * Move every point that is outside the table to the nearest point on the
 * boundary, so the ball hugs the perimeter instead of leaving the table.
 * Returns a new array.
 */
export function clampPath(path, env) {
  const b = tableBounds(env);
  return path.map(([x, y]) => [
    Math.min(Math.max(x, b.minX), b.maxX),
    Math.min(Math.max(y, b.minY), b.maxY)
  ]);
}

/**
 * Scale a path up (or down) to fill the table width, centered on the table.
 *
 * Uniform (default): one scale factor so the path's width matches the table
 * width and its shape is preserved. Anything that then overflows the table
 * vertically is expected to be clamped with clampPath().
 *
 * Stretch: scale x and y independently so the path's bounding box matches the
 * table exactly (circles become ellipses).
 *
 * Returns a new array.
 */
export function fillPath(path, env, { stretch = false } = {}) {
  if (!path || path.length === 0) {
    return path;
  }

  const b = tableBounds(env);
  const tableWidth = b.maxX - b.minX;
  const tableHeight = b.maxY - b.minY;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of path) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const pathWidth = maxX - minX;
  const pathHeight = maxY - minY;

  // A zero-size extent can't be scaled; leave that axis alone
  const scaleX = pathWidth > 0 ? tableWidth / pathWidth : 1;
  const scaleY = pathHeight > 0 ? tableHeight / pathHeight : 1;
  const sx = scaleX;
  const sy = stretch ? scaleY : scaleX;

  const pathCenterX = (minX + maxX) / 2;
  const pathCenterY = (minY + maxY) / 2;
  const tableCenterX = (b.minX + b.maxX) / 2;
  const tableCenterY = (b.minY + b.maxY) / 2;

  return path.map(([x, y]) => [
    (x - pathCenterX) * sx + tableCenterX,
    (y - pathCenterY) * sy + tableCenterY
  ]);
}
