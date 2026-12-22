/**
 * Harmonograph.
 *
 * Imitates the drawing machine with swinging pendulums: each axis is driven by
 * two slightly detuned pendulums, and the swing slowly dies away. The result is
 * a woven, spirograph-like line that starts at the table edge and winds in
 * toward the center (Reverse draws it from the center out).
 *
 * The swing is as wide as the table in both directions, so unlike a Lissajous
 * curve it uses the full rectangle.
 *
 * https://en.wikipedia.org/wiki/Harmonograph
 */

const TAU = Math.PI * 2;
const POINTS_PER_WAVE = 24;
const SMALLEST_SWING = 2; // in ball diameters; the drawing ends when the swing shrinks to this

class Harmonograph {

  constructor(env) {
    this.key = "harmonograph";
    this.name = "Harmonograph";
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
      "freqX": slider("Frequency X", 1, 10, 3, 1),
      "freqY": slider("Frequency Y", 1, 10, 2, 1),
      "detune": slider("Detune", 0, 0.1, 0.02, 0.005),
      "phase": slider("Phase", 0, 360, 90, 1),
      "decay": slider("Decay", 0, 5, 3, 0.1),
      "cycles": slider("Length", 2, 40, 12, 1),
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
    this.config.freqX.value = read(1);
    this.config.freqY.value = read(2);
    this.config.detune.value = read(3);
    this.config.phase.value = read(4);
    this.config.decay.value = read(5);
    this.config.cycles.value = read(6);

    // Display selected values
    const show = (n, text) => {
      document.querySelector('#pattern-controls > div.pattern-control:nth-child(' + n + ') > span').innerHTML = text;
    };
    show(1, this.config.freqX.value);
    show(2, this.config.freqY.value);
    show(3, this.config.detune.value);
    show(4, this.config.phase.value + '°');
    show(5, this.config.decay.value);
    show(6, this.config.cycles.value + ' swings');

    this.path = this.calc(
      this.config.freqX.value,
      this.config.freqY.value,
      this.config.detune.value,
      this.config.phase.value,
      this.config.decay.value,
      this.config.cycles.value
    );

    return this.path;
  }

  /**
   * Calculate the pattern as one path of [x, y] points, centered on (0, 0).
   *
   * @param {number} freqX Swings of the X pendulums per cycle
   * @param {number} freqY Swings of the Y pendulums per cycle
   * @param {number} detune How far the second pendulum on each axis is out of tune (fraction)
   * @param {number} phase Phase of the Y pendulums, in degrees
   * @param {number} decay The swing shrinks to e^-decay of its size by the end
   *   (the drawing stops early if the swing gets too small for the ball)
   * @param {number} cycles How many cycles to draw
   **/
  calc(freqX, freqY, detune, phase, decay, cycles) {
    const halfW = this.width / 2;
    const halfH = this.height / 2;
    const offset = (phase / 360) * TAU;

    // Stop once the swing is down to a couple of ball diameters: past that the
    // loops pile up in the middle with no room between tracks for the ball
    let end = cycles;
    const minFade = (SMALLEST_SWING * this.env.ball.diameter) / halfH;
    if (decay > 0 && minFade < 1) {
      end = Math.min(cycles, (cycles * -Math.log(minFade)) / decay);
    }

    const steps = Math.ceil(end * (Math.max(freqX, freqY) * (1 + detune)) * POINTS_PER_WAVE);
    const path = [];

    for (let i = 0; i <= steps; i++) {
      const t = (end * i) / steps;
      const fade = Math.exp((-decay * t) / cycles);

      // Two pendulums per axis, each half the swing, so the peak is the table edge
      const x = 0.5 * (Math.sin(TAU * freqX * t) + Math.sin(TAU * freqX * (1 + detune) * t));
      const y = 0.5 * (Math.sin(TAU * freqY * t + offset) + Math.sin(TAU * freqY * (1 - detune) * t + offset));

      path.push([halfW * fade * x, halfH * fade * y]);
    }

    return path;
  }
}

export default Harmonograph;
