/**
 * Builds src/js/patterns/utils/hersheyFonts.json from the `hersheytext`
 * package's data (Hershey fonts, public domain / EMSL port, MIT wrapper).
 *
 * The generated file is committed, so this only needs re-running if the
 * font selection below changes.
 *
 *   npm pack hersheytext && tar xzf hersheytext-*.tgz
 *   node scripts/build-hershey.mjs package/hersheytext.json
 *
 * Output glyph format (y is flipped so +y is up and the baseline is y = 0):
 *   fonts[name] = { height, glyphs: { "A": { w: advance, s: [[[x, y], ...], ...] } } }
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const input = process.argv[2] || 'node_modules/hersheytext/hersheytext.json';
const output = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/js/patterns/utils/hersheyFonts.json'
);

// our name -> hersheytext font key
const FONTS = {
  script: 'scripts',
  scriptc: 'scriptc',
  sans: 'futural',
  serif: 'timesr'
};

// In the source data the baseline is at y = 22 (y grows downward) and
// capital letters are 21 units tall.
const BASELINE = 22;
const CAP_HEIGHT = 21;

const source = JSON.parse(readFileSync(input, 'utf8'));
const result = {};

for (const [name, key] of Object.entries(FONTS)) {
  const glyphs = {};
  source[key].chars.forEach((glyph, index) => {
    const code = 33 + index;
    if (code > 126) return;

    // "M5,1 L5,22 M6,2 L6,21" -> one stroke per M
    const strokes = glyph.d
      .split('M')
      .map((chunk) => chunk.trim())
      .filter(Boolean)
      .map((chunk) => {
        const points = [...chunk.matchAll(/(-?\d+),(-?\d+)/g)].map((m) => [
          parseInt(m[1], 10),
          BASELINE - parseInt(m[2], 10)
        ]);
        return points;
      })
      .filter((points) => points.length > 0);

    glyphs[String.fromCharCode(code)] = { w: glyph.o * 2, s: strokes };
  });
  result[name] = { height: CAP_HEIGHT, glyphs };
}

writeFileSync(output, JSON.stringify(result));
console.log('Wrote ' + output);
