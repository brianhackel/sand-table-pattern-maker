/**
 * Image.
 *
 * Draws an uploaded picture as one continuous line: outlines of the dark
 * shapes plus cross-hatching that gets denser where the picture is darker.
 *
 * The ball can't lift, so the strokes are joined by routing back along
 * grooves that are already drawn wherever possible (see utils/ImageRoute.js).
 * Lines closer together than the ball is wide just plough flat, so the
 * spacing never goes below about a ball width.
 *
 * Until an image is uploaded a built-in sample (a shaded sphere) is drawn.
 */

import {
  contourLoops,
  simplifyLoop,
  polylineLength
} from './utils/ImageContours.js';
import { resample, normalize, blur, hatchRuns } from './utils/ImageHatch.js';
import { routeStrokes } from './utils/ImageRoute.js';

// Tone (darkness) at which each shading level starts, and the angle each adds
// to the hatch angle. Level 1 is a single set of lines, level 2 crosses it,
// level 3 adds diagonals.
const LEVEL_THRESHOLDS = [0.3, 0.55, 0.78];
const LEVEL_ANGLES = [0, 90, 45];

// Longest side, in pixels, that an uploaded image is kept at
const MAX_SOURCE_SIZE = 512;

/**
 * Built-in sample: a sphere lit from the upper left, casting a shadow.
 * Returns a grayscale image, 1 = white.
 */
function sampleSource() {
  const width = 260;
  const height = 112;
  const lum = new Float32Array(width * height).fill(1);
  const cx = 105;
  const cy = 52;
  const radius = 42;
  const light = [-0.5, -0.55, 0.67];
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      // Cast shadow on the ground, to the right of the sphere
      const sx = (i - (cx + 62)) / 62;
      const sy = (j - (cy + radius - 6)) / 11;
      if (sx * sx + sy * sy < 1) {
        lum[j * width + i] = 0.35;
      }
      const dx = (i - cx) / radius;
      const dy = (j - cy) / radius;
      const r2 = dx * dx + dy * dy;
      if (r2 < 1) {
        const dz = Math.sqrt(1 - r2);
        const lit = Math.max(0, dx * light[0] + dy * light[1] + dz * light[2]);
        lum[j * width + i] = 1 - (0.25 + 0.7 * (1 - lit));
      }
    }
  }
  return { width, height, lum };
}

class Image {

  constructor(env) {
    this.key = "image";
    this.name = "Image";
    this.env = env;

    const slider = (name, min, max, value, step, display = true) => ({
      "name": name,
      "value": null,
      "input": {
        "type": "createSlider",
        "params": [min, max, value, step],
        "class": "slider",
        "displayValue": display
      }
    });

    const checkbox = (name, checked) => ({
      "name": name,
      "value": null,
      "input": {
        "type": "createCheckbox",
        "attributes": [{
          "type": "checkbox",
          "checked": null
        }],
        "params": [0, 1, checked ? 1 : 0],
        "displayValue": false
      }
    });

    // Inputs are looked up by name in draw(), so the order here only decides
    // the order on screen
    this.config = {
      "image": {
        "name": "Image",
        "value": null,
        "input": {
          "type": "createFileInput",
          "params": [],
          "displayValue": false
        }
      },
      "contrast": slider("Contrast", 0.5, 3, 1.2, 0.1),
      "smoothing": slider("Smoothing", 0, 4, 1, 1),
      "invert": checkbox("Invert", false),
      "outlines": checkbox("Outlines", true),
      "cutoff": slider("Outline cutoff", 0.1, 0.9, 0.5, 0.05),
      "levels": slider("Shading levels", 0, 3, 2, 1),
      "spacing": slider("Line spacing (balls)", 1.2, 4, 2, 0.1),
      "angle": slider("Hatch angle (𝜃)", 0, 179, 45, 1)
    };

    // The picture to draw: { width, height, lum } with lum in [0, 1], 1 = white
    this.source = null;
    this.path = [];
  }

  /**
   * Called by the sketch when the user picks a file. "done" is called once the
   * picture is ready so the sketch can redraw.
   */
  handleFile(file, done) {
    if (!file || file.type !== 'image') {
      return;
    }
    const img = new window.Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_SOURCE_SIZE / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      // Transparent areas count as white paper
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const rgba = ctx.getImageData(0, 0, width, height).data;
      const lum = new Float32Array(width * height);
      for (let p = 0; p < lum.length; p++) {
        lum[p] = (0.299 * rgba[4 * p] + 0.587 * rgba[4 * p + 1] + 0.114 * rgba[4 * p + 2]) / 255;
      }
      this.source = { width, height, lum };
      done();
    };
    img.src = file.data;
  }

  draw() {

    // Update object. Looked up by input name rather than position
    const input = (name) => document.querySelector('#pattern-controls input[name=' + name + ']');
    const number = (name) => parseFloat(input(name).value);
    this.config.contrast.value = number('contrast');
    this.config.smoothing.value = number('smoothing');
    this.config.invert.value = input('invert').checked;
    this.config.outlines.value = input('outlines').checked;
    this.config.cutoff.value = number('cutoff');
    this.config.levels.value = number('levels');
    this.config.spacing.value = number('spacing');
    this.config.angle.value = number('angle');

    // Display selected values
    const show = (name, text) => {
      const span = input(name).parentElement.querySelector('span');
      if (span) {
        span.innerHTML = text;
      }
    };
    show('contrast', this.config.contrast.value);
    show('smoothing', this.config.smoothing.value);
    show('cutoff', this.config.cutoff.value);
    show('levels', this.config.levels.value);
    show('spacing', this.config.spacing.value);
    show('angle', this.config.angle.value + '°');

    if (!this.source) {
      this.source = sampleSource();
    }

    this.path = this.calc(this.source, {
      contrast: this.config.contrast.value,
      smoothing: this.config.smoothing.value,
      invert: this.config.invert.value,
      outlines: this.config.outlines.value,
      cutoff: this.config.cutoff.value,
      levels: this.config.levels.value,
      spacing: this.config.spacing.value,
      angle: this.config.angle.value
    });

    return this.path;
  }

  /**
   * Calculate the path for a picture as [x, y] points centered on (0, 0).
   * "source" is { width, height, lum }.
   **/
  calc(source, options) {
    const ball = this.env.ball.diameter;
    const tableW = this.env.table.x.max - this.env.table.x.min;
    const tableH = this.env.table.y.max - this.env.table.y.min;

    // Fit the picture inside the table, keeping its shape
    const scale = Math.min(tableW / source.width, tableH / source.height);
    const width = source.width * scale;
    const height = source.height * scale;

    // Work on a grid with cells half a ball wide
    const cell = ball / 2;
    const gw = Math.max(8, Math.round(width / cell));
    const gh = Math.max(8, Math.round(height / cell));
    const cx = width / gw;
    const cy = height / gh;

    // Darkness in [0, 1]: 1 = draw heavily
    let dark = resample(source.lum, source.width, source.height, gw, gh).map((x) => 1 - x);
    if (options.invert) {
      dark = dark.map((x) => 1 - x);
    }
    dark = normalize(dark);
    dark = dark.map((x) => Math.min(1, Math.max(0, (x - 0.5) * options.contrast + 0.5)));
    dark = blur(dark, gw, gh, options.smoothing);

    // Grid coordinates to table coordinates (y runs up on the table)
    const toTable = ([gx, gy]) => [
      -width / 2 + (gx + 0.5) * cx,
      height / 2 - (gy + 0.5) * cy
    ];

    const strokes = [];

    // Outlines of the dark shapes
    if (options.outlines) {
      for (const loop of contourLoops(dark, gw, gh, options.cutoff)) {
        const points = simplifyLoop(loop.map(toTable), 0.25 * cell);
        if (points.length >= 3 && polylineLength(points, true) >= 4 * ball) {
          strokes.push({ points, closed: true });
        }
      }
    }

    // Hatching: each shading level adds a set of lines over the darker parts
    const spacingCells = (options.spacing * ball) / cell;
    for (let level = 0; level < options.levels; level++) {
      const runs = hatchRuns(dark, gw, gh, {
        angle: options.angle + LEVEL_ANGLES[level],
        spacing: spacingCells,
        level: LEVEL_THRESHOLDS[level],
        minLength: (3 * ball) / cell,
        maxGap: (1.5 * ball) / cell,
        overshoot: (0.6 * ball) / cell
      });
      for (const run of runs) {
        strokes.push({ points: run.map(toTable), closed: false });
      }
    }

    if (strokes.length === 0) {
      return [[0, 0], [0, 0.01]];
    }

    return routeStrokes(strokes, {
      lat: ball / 3,
      hopPenalty: 6,
      start: [-width / 2, height / 2]
    });
  }
}

export default Image;
