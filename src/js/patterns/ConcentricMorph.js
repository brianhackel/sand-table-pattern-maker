/**
 * Concentric Morph.
 *
 * One continuous spiral that winds in from the table edge to the middle. The
 * outer turn is a rounded rectangle that fills the table; as it winds inward
 * each turn is shrunk and gradually morphs toward a circle, optionally twisting
 * a little further with every turn.
 *
 * Every turn is a superellipse, |x / a|^n + |y / b|^n = 1: n = 2 is an ellipse
 * and a large n is a rounded rectangle.
 *
 * Reverse draws it from the middle out.
 */

const TAU = Math.PI * 2;
const STEPS_PER_TURN = 180;
const OUTLINE_SAMPLES = 72; // points used to measure how far a turn reaches
const WOBBLE_LOBES = 12;

/** Point on a superellipse with semi-axes a and b, at parameter t */
function superellipse(a, b, n, t) {
  const c = Math.cos(t);
  const s = Math.sin(t);
  const p = 2 / n;
  return [a * Math.sign(c) * Math.pow(Math.abs(c), p), b * Math.sign(s) * Math.pow(Math.abs(s), p)];
}

class ConcentricMorph {

  constructor(env) {
    this.key = "concentricmorph";
    this.name = "Concentric Morph";
    this.env = env;
    this.fillsTable = true; // already spans the table edge to edge: hides "Fill the table"
    this.width = env.table.x.max - env.table.x.min;
    this.height = env.table.y.max - env.table.y.min;

    const slider = (name, min, max, value, step) => ({
      "name": name,
      "value": null,
      "input": {
        "type": "createSlider",
        "params": [min, max, value, step],
        "class": "slider",
        "displayValue": true
      }
    });

    // Turns are at least a ball diameter apart in the narrow direction
    const maxRings = Math.max(3, Math.floor(this.height / 2 / env.ball.diameter) - 1);

    this.config = {
      "rings": slider("Rings", 2, maxRings, Math.min(8, maxRings), 1),
      "edge": slider("Edge Shape", 0, 1, 0.6, 0.05),
      "center": slider("Center Shape", 0, 1, 0.7, 0.05),
      "twist": slider("Twist", -180, 180, 30, 1),
      "wobble": slider("Wobble", 0, 1, 0, 0.05),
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
    const read = (n) => parseFloat(document.querySelector('#pattern-controls > div:nth-child(' + n + ') > input').value);
    this.config.rings.value = read(1);
    this.config.edge.value = read(2);
    this.config.center.value = read(3);
    this.config.twist.value = read(4);
    this.config.wobble.value = read(5);

    // Display selected values
    const show = (n, text) => {
      document.querySelector('#pattern-controls > div.pattern-control:nth-child(' + n + ') > span').innerHTML = text;
    };
    show(1, this.config.rings.value);
    show(2, this.config.edge.value);
    show(3, this.config.center.value);


    this.path = this.calc(
      this.config.rings.value,
      this.config.edge.value,
      this.config.center.value,
      this.config.twist.value,
      this.config.wobble.value
    );

    // Twist and wobble are held back if they would squash the turns together
    show(4, this.config.twist.value + '°'
      + (this.twistUsed !== this.config.twist.value ? ' (limited to ' + this.twistUsed + '°)' : ''));
    show(5, this.config.wobble.value
      + (this.wobbleUsed !== this.config.wobble.value ? ' (limited to ' + this.wobbleUsed + ')' : ''));

    return this.path;
  }

  /**
   * Calculate the pattern as one path of [x, y] points, centered on (0, 0).
   *
   * @param {number} rings Number of turns of the spiral
   * @param {number} edge 0 = the outer turn is an ellipse, 1 = nearly a rectangle
   * @param {number} center 0 = turns keep the outer shape, 1 = they become circles by the middle
   * @param {number} twist Degrees the innermost turn is rotated from the outer one
   * @param {number} wobble 0 = smooth, 1 = a ripple around every turn
   **/
  spiral(rings, edge, center, twist, wobble) {
    const halfW = this.width / 2;
    const halfH = this.height / 2;
    const outerN = 2 + 8 * edge;
    const innermost = 1 / (rings + 1); // size of the last turn, as a fraction of the first
    const total = rings * STEPS_PER_TURN;
    const twistRad = (twist * Math.PI) / 180;

    const path = [];
    for (let i = 0; i <= total; i++) {
      const progress = i / total; // 0 at the table edge, 1 in the middle
      const scale = 1 - (1 - innermost) * progress;
      const morph = center * progress; // how far the shape has become a circle
      const a = halfW + (halfH - halfW) * morph;
      const n = outerN + (2 - outerN) * morph;
      const turn = twistRad * progress;
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const rotate = ([x, y]) => [x * cos - y * sin, x * sin + y * cos];

      // How far this turn reaches once twisted, so it can be kept on the table
      let reachX = 0;
      let reachY = 0;
      for (let k = 0; k < OUTLINE_SAMPLES; k++) {
        const [x, y] = rotate(superellipse(a, halfH, n, (k / OUTLINE_SAMPLES) * TAU));
        reachX = Math.max(reachX, Math.abs(x));
        reachY = Math.max(reachY, Math.abs(y));
      }
      const fit = Math.min(1, halfW / reachX, halfH / reachY);

      const angle = (i / STEPS_PER_TURN) * TAU;
      const ripple = 1 - wobble * 0.05 * (1 - Math.sin(WOBBLE_LOBES * angle)); // never bigger than 1
      const [x, y] = rotate(superellipse(a, halfH, n, angle));
      path.push([x * scale * fit * ripple, y * scale * fit * ripple]);
    }

    return path;
  }

  /**
   * Smallest distance between two different turns of the spiral
   */
  gap(path, cell) {
    const grid = new Map();
    path.forEach(([x, y], i) => {
      const key = Math.floor(x / cell) + ',' + Math.floor(y / cell);
      if (!grid.has(key)) {
        grid.set(key, []);
      }
      grid.get(key).push(i);
    });

    let smallest = Infinity;
    path.forEach(([x, y], i) => {
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (const j of grid.get((cx + dx) + ',' + (cy + dy)) || []) {
            // Points a long way along the line are on a different turn
            if (j - i > STEPS_PER_TURN / 2) {
              smallest = Math.min(smallest, Math.hypot(x - path[j][0], y - path[j][1]));
            }
          }
        }
      }
    });
    return smallest;
  }

  /**
   * Calculate the pattern. Twisting and wobbling make neighbouring turns cross
   * or squash together, so both are reduced by the same share, as far as needed
   * to keep the turns a ball width apart. `twistUsed` and `wobbleUsed` hold
   * what was actually applied.
   **/
  calc(rings, edge, center, twist, wobble) {
    const ball = this.env.ball.diameter;
    const clear = (path) => this.gap(path, ball) >= 0.95 * ball;

    this.twistUsed = twist;
    this.wobbleUsed = wobble;
    const path = this.spiral(rings, edge, center, twist, wobble);
    if ((twist === 0 && wobble === 0) || clear(path)) {
      return path;
    }

    // Find the biggest share of both that still fits
    let low = 0;
    let high = 1;
    for (let k = 0; k < 8; k++) {
      const mid = (low + high) / 2;
      if (clear(this.spiral(rings, edge, center, twist * mid, wobble * mid))) {
        low = mid;
      } else {
        high = mid;
      }
    }
    this.twistUsed = Math.round(twist * low);
    this.wobbleUsed = Math.round(wobble * low * 20) / 20;
    return this.spiral(rings, edge, center, this.twistUsed, this.wobbleUsed);
  }
}

export default ConcentricMorph;
