/**
 * Parse G-code text into a path of centered [x, y] points: the inverse of
 * createGcode() in gCode.js, which shifts the path by half the table size.
 *
 * Only absolute G0/G1 moves with an X and/or Y word are used; everything else
 * (comments, F-only moves, M-codes, ...) is ignored. G91 (relative mode) is
 * honoured, other axes and arcs are not supported.
 */
export default function parseGcode(text, env) {
  const offset_x = env.table.x.max / 2;
  const offset_y = env.table.y.max / 2;

  const path = [];
  let x = 0;
  let y = 0;
  let relative = false;

  for (const raw of text.split(/\r?\n/)) {
    // Strip ";" and "(...)" comments
    const line = raw.replace(/;.*$/, '').replace(/\(.*?\)/g, '').trim().toUpperCase();
    if (!line) {
      continue;
    }

    if (/^G90\b/.test(line)) {
      relative = false;
      continue;
    }
    if (/^G91\b/.test(line)) {
      relative = true;
      continue;
    }
    if (!/^G0?[01]\b/.test(line)) {
      continue;
    }

    const mx = line.match(/\bX(-?\d*\.?\d+)/);
    const my = line.match(/\bY(-?\d*\.?\d+)/);
    if (!mx && !my) {
      continue;
    }
    if (mx) {
      x = relative ? x + parseFloat(mx[1]) : parseFloat(mx[1]);
    }
    if (my) {
      y = relative ? y + parseFloat(my[1]) : parseFloat(my[1]);
    }
    path.push([x - offset_x, y - offset_y]);
  }

  return path;
}
