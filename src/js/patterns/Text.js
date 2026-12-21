import { STYLES, CAP_HEIGHT, buildTextPath, pathBounds } from './utils/TextLayout.js';

/**
 * Text
 *
 * Single-stroke lettering built from the Hershey fonts: cursive script,
 * sans/serif lines, and outlined block/stencil letters. The path never lifts,
 * so connections between letters and lines are drawn (or retraced).
 */
class Text {

  constructor(env) {

    this.key = "text";

    this.name = "Text";

    this.env = env;

    // Order matters: draw() looks the inputs up by their `name` attribute,
    // which matches the keys here
    this.config = {
      "style": {
        "name": "Style",
        "value": null,
        "input": {
          "type": "createSelect",
          "options": Object.fromEntries(
            Object.entries(STYLES).map(([key, style]) => [key, style.label])
          ),
          "class": "select"
        }
      },
      "text": {
        "name": "Text",
        "value": null,
        "input": {
          "type": "createTextarea",
          "attributes" : {
            "rows": 6,
            "cols": 22,
          },
          "value" : "Hello\nWorld",
          "params" : []
        }
      },
      "align": {
        "name": "Align",
        "value": null,
        "input": {
          "type": "createSelect",
          "options": {
            "center": "Center",
            "left": "Left",
            "right": "Right"
          },
          "class": "select"
        }
      },
      "size": {
        "name": "Letter Height",
        "value": null,
        "input": {
          "type": "createSlider",
          "params" : [
            15,
            120,
            40,
            1
          ],
          "class": "slider",
          "displayValue": true
        }
      },
      "fit": {
        "name": "Fit to Table",
        "value": null,
        "input": {
          "type": "createCheckbox",
          "attributes" : [{
            "type" : "checkbox",
            "checked" : null
          }],
          "params": [0, 1, 0],
          "displayValue": false
        }
      },
      "tracking": {
        "name": "Letter Spacing",
        "value": null,
        "input": {
          "type": "createSlider",
          "params" : [
            -6,
            12,
            0,
            0.5
          ],
          "class": "slider",
          "displayValue": true
        }
      },
      "line_spacing": {
        "name": "Line Spacing",
        "value": null,
        "input": {
          "type": "createSlider",
          "params" : [
            0.6,
            2.0,
            1.0,
            0.05
          ],
          "class": "slider",
          "displayValue": true
        }
      },
      "smoothing": {
        "name": "Smoothing",
        "value": null,
        "input": {
          "type": "createSlider",
          "params" : [
            0,
            3,
            1,
            1
          ],
          "class": "slider",
          "displayValue": true
        }
      },
      "thickness": {
        "name": "Block Thickness",
        "value": null,
        "input": {
          "type": "createSlider",
          "params" : [
            0.1,
            0.5,
            0.28,
            0.02
          ],
          "class": "slider",
          "displayValue": true
        }
      }
    };

    this.path = [];
  }

  /**
   * Read a control's element by its `name` attribute
   */
  control(name) {
    return document.querySelector('#pattern-controls [name="' + name + '"]');
  }

  /**
   * Show a value next to a slider
   */
  display(name, text) {
    const span = this.control(name).parentElement.querySelector('span');
    if (span) {
      span.innerHTML = text;
    }
  }

  draw() {

    // Update object from the form
    this.config.style.value = this.control("style").value;
    this.config.text.value = this.control("text").value;
    this.config.align.value = this.control("align").value;
    this.config.size.value = parseFloat(this.control("size").value);
    this.config.fit.value = this.control("fit").checked;
    this.config.tracking.value = parseFloat(this.control("tracking").value);
    this.config.line_spacing.value = parseFloat(this.control("line_spacing").value);
    this.config.smoothing.value = parseInt(this.control("smoothing").value);
    this.config.thickness.value = parseFloat(this.control("thickness").value);

    // Display
    this.display("size", this.config.fit.value ? "auto" : this.config.size.value + " mm");
    this.display("tracking", this.config.tracking.value);
    this.display("line_spacing", Math.round(this.config.line_spacing.value * 100) + "%");
    this.display("smoothing", this.config.smoothing.value === 0 ? "off" : this.config.smoothing.value);
    this.display("thickness", Math.round(this.config.thickness.value * 100) + "%");

    return this.calc(this.config.text.value, {
      style: this.config.style.value,
      align: this.config.align.value,
      size: this.config.size.value,
      fit: this.config.fit.value,
      tracking: this.config.tracking.value,
      lineSpacing: this.config.line_spacing.value,
      smoothing: this.config.smoothing.value,
      thickness: this.config.thickness.value
    });
  }

  /**
   * Build the text path, scaled to millimeters and centered on (0, 0)
   *
   * @param {string} text
   * @param {object} options see buildTextPath() plus
   *   size  letter (cap) height in mm
   *   fit   scale the text to fill the table instead of using `size`
   */
  calc(text, options) {

    // Return single-point path if string is empty
    // This prevents the main "draw" function from breaking
    if (text.trim().length === 0) {
      return [[0, 0]];
    }

    const raw = buildTextPath(text, options);
    const box = pathBounds(raw);

    // Font units -> mm
    let scale = options.size / CAP_HEIGHT;
    if (options.fit) {
      const margin = this.env.ball.diameter / 2;
      const width = this.env.table.x.max - this.env.table.x.min - 2 * margin;
      const height = this.env.table.y.max - this.env.table.y.min - 2 * margin;
      scale = Math.min(
        width / Math.max(box.maxX - box.minX, 1e-6),
        height / Math.max(box.maxY - box.minY, 1e-6)
      );
    }

    // Scale and center the bounding box on the origin
    const cx = (box.minX + box.maxX) / 2;
    const cy = (box.minY + box.maxY) / 2;
    return raw.map((point) => [
      (point[0] - cx) * scale,
      (point[1] - cy) * scale
    ]);
  }

}

export default Text;
