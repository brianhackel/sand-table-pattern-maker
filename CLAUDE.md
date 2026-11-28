# CLAUDE.md

Browser app (p5.js + Vite) that generates sand-table drawing paths and exports G-code or Theta-Rho (`.thr`, Sisyphus) files. Deployed to GitHub Pages on push to `main` (`.github/workflows/publish.yml`).

## Commands

- `npm run dev` — Vite dev server (root is `src/`, opens browser)
- `npm run build` — production build to `dist/` (base path `/sand-table-pattern-maker/`)
- `npm run lint` — ESLint over `src/js`
- `node sand-pattern.mjs --pattern=circle > circle.json` — CLI; currently only supports `circle`
- `node ./scripts/optimize-thr.mjs <file.thr>` — simplify a THR track using table/ball size
- `node ./scripts/create-new.js <PatternName>` — scaffold a new pattern

There is no test suite. Requires Node >= 22.

## Layout

- `src/index.html`, `src/css/` — page and styles
- `src/js/sand_table_pattern_maker.js` — main p5 sketch (~1100 lines): setup/draw loop, UI wiring, table/path rendering, playback, download, path optimization, heightmap image, per-pattern config persistence in `localStorage` (keys `v{app_version}_{pattern}`), URL `?pattern=` handling
- `src/js/env.js` — shared environment object (table size in mm, ball diameter, motor speed, canvas size, app version). Also a separate Vite entry, and imported by patterns and the CLI
- `src/js/gCode.js`, `src/js/thetaRho.js` — output format converters
- `src/js/patterns/` — one class per pattern, registered in `patterns/index.js`; `utils/` has `Easing.js` and `Utilities.js`
- `dist/` is gitignored in `.gitignore` but some build files are tracked; don't hand-edit

## Pattern classes

Each pattern (e.g. `Circle.js`) is a class taking `env` with:

- `key`, `name` — `key` must match the lowercase key in `patterns/index.js`; `name` is the UI label
- `config` — object of inputs; each has `name`, `value`, and `input` (`type` is a p5 creator like `createSlider`/`createCheckbox`, plus `params`, `class`, `displayValue`)
- `draw()` — reads UI values from the DOM, updates `config`, calls `calc`, returns the path. **It finds inputs by positional selectors** such as `#pattern-controls > div:nth-child(1) > input`, so the order of keys in `config` must match the selectors in `draw()`
- `calc(...)` — pure algorithm returning the path coordinates (this is what the CLI calls)

To add a pattern: run `create-new.js` (copies `SpiralZigZag.js` as a template and inserts sorted import + entry into `patterns/index.js`), then implement `config`/`draw`/`calc`. Convention is a `pattern/{Name}` git branch per pattern. Add it to the Patterns list in `readme.md`.

## Gotchas

- Changing the saved config shape of a pattern may break loading stale `localStorage` state; the version in `env.app.version` (and `app_version` in the sketch) namespaces saved configs.
- Coordinates are in table units (mm); the table is 472 × 380 with origin at a corner, and patterns often center at (0, 0) — check how the sketch maps them before assuming.
- Paths are arrays of `[x, y]` points; `@markroland/path-helper` provides path utilities.
