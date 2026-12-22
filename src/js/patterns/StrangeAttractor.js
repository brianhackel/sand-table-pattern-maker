/**
 * Strange Attractor.
 *
 * Follows one trajectory of a chaotic system (Lorenz, Rossler or Thomas),
 * which loops around and around without ever repeating or crossing itself in
 * 3D, then looks at it from a chosen angle. The seed picks a different starting
 * point, which gives a different order of loops.
 *
 * The flat view is stretched to the table, edge to edge.
 *
 * https://en.wikipedia.org/wiki/Attractor#Strange_attractor
 */

// Each system: its equations, a time step, roughly how long one loop takes,
// a start point and how far the flat view is tilted from looking down the z axis
// (90 degrees = from the side, so the picture is x against z)
const SYSTEMS = {
  lorenz: {
    derive: ([x, y, z]) => [10 * (y - x), x * (28 - z) - y, x * y - (8 / 3) * z],
    dt: 0.005,
    loop: 0.8,
    start: [1, 1, 1],
    tilt: 90
  },
  rossler: {
    derive: ([x, y, z]) => [-y - z, x + 0.2 * y, 0.2 + z * (x - 5.7)],
    dt: 0.02,
    loop: 6,
    start: [1, 1, 0],
    tilt: 40
  },
  thomas: {
    derive: ([x, y, z]) => [Math.sin(y) - 0.208186 * x, Math.sin(z) - 0.208186 * y, Math.sin(x) - 0.208186 * z],
    dt: 0.05,
    loop: 12,
    start: [1, 0.5, 0.2],
    tilt: 55
  }
};

const WARM_UP_LOOPS = 3;

/** One step of the classic fourth-order Runge-Kutta method */
function rk4(derive, p, dt) {
  const add = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const k1 = derive(p);
  const k2 = derive(add(p, k1, dt / 2));
  const k3 = derive(add(p, k2, dt / 2));
  const k4 = derive(add(p, k3, dt));
  return [
    p[0] + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
    p[1] + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
    p[2] + (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
  ];
}

class StrangeAttractor {

  constructor(env) {
    this.key = "strangeattractor";
    this.name = "Strange Attractor";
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

    this.config = {
      "system": {
        "name": "Attractor",
        "value": null,
        "input": {
          "type": "createSelect",
          "options": {
            "lorenz": "Lorenz",
            "rossler": "Rossler",
            "thomas": "Thomas"
          }
        }
      },
      "seed": slider("Seed", 1, 999, 1, 1),
      "loops": slider("Length", 2, 100, 20, 1),
      "view": slider("View Angle", 0, 360, 0, 1),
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
    this.config.system.value = document.querySelector('#pattern-controls > div:nth-child(1) > select').value;
    const read = (n) => parseFloat(document.querySelector('#pattern-controls > div:nth-child(' + n + ') > input').value);
    this.config.seed.value = read(2);
    this.config.loops.value = read(3);
    this.config.view.value = read(4);

    // Display selected values
    const show = (n, text) => {
      document.querySelector('#pattern-controls > div.pattern-control:nth-child(' + n + ') > span').innerHTML = text;
    };
    show(2, this.config.seed.value);
    show(3, this.config.loops.value + ' loops');
    show(4, this.config.view.value + '°');

    this.path = this.calc(
      this.config.system.value,
      this.config.seed.value,
      this.config.loops.value,
      this.config.view.value
    );

    return this.path;
  }

  /**
   * Calculate the pattern as one path of [x, y] points, centered on (0, 0).
   *
   * @param {string} system lorenz, rossler or thomas
   * @param {number} seed Picks the starting point
   * @param {number} loops Roughly how many loops of the attractor to draw
   * @param {number} view Angle to look at it from, in degrees
   **/
  calc(system, seed, loops, view) {
    const s = SYSTEMS[system] || SYSTEMS.lorenz;

    // A different, repeatable start for every seed
    const nudge = (n) => Math.sin(seed * 12.9898 + n * 78.233) * 0.5;
    let p = [s.start[0] + nudge(1), s.start[1] + nudge(2), s.start[2] + nudge(3)];

    // Let the trajectory settle onto the attractor before drawing
    const warmUp = Math.ceil((WARM_UP_LOOPS * s.loop) / s.dt);
    for (let i = 0; i < warmUp; i++) {
      p = rk4(s.derive, p, s.dt);
    }

    // Look at it: turn around the vertical axis, then tilt toward the viewer
    const turn = (view * Math.PI) / 180;
    const tilt = (s.tilt * Math.PI) / 180;
    const project = ([x, y, z]) => [
      x * Math.cos(turn) - y * Math.sin(turn),
      (x * Math.sin(turn) + y * Math.cos(turn)) * Math.cos(tilt) + z * Math.sin(tilt)
    ];

    const steps = Math.ceil((loops * s.loop) / s.dt);
    const flat = [project(p)];
    for (let i = 0; i < steps; i++) {
      p = rk4(s.derive, p, s.dt);
      flat.push(project(p));
    }

    // Stretch the view over the table, edge to edge
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [x, y] of flat) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const sx = maxX > minX ? this.width / (maxX - minX) : 1;
    const sy = maxY > minY ? this.height / (maxY - minY) : 1;

    return flat.map(([x, y]) => [(x - (minX + maxX) / 2) * sx, (y - (minY + maxY) / 2) * sy]);
  }
}

export default StrangeAttractor;
