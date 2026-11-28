# TODO

Open work for the OctoPrint sand table plugin. Ask Claude "what's left?" and it will read this file.

## Next
- [ ] Test **Send to OctoPrint** (upload + select) on the Pi, ideally with the printer disconnected or a virtual printer
- [ ] Test **Send and Print** (upload, select, start) on the real table
  - If the upload fails, fall back to a `SimpleApiPlugin` endpoint in `octoprint_sandtable/__init__.py` that receives the G-code and starts the job
- [ ] Make the send/download buttons look better (spacing between them is off)
- [ ] Decide whether the bounds check should include a safety margin (the sample G-code stays 5 mm inside the left/bottom edges)

## Packaging
- [ ] Release zip for Plugin Manager "install from URL" (add `MANIFEST.in` with `recursive-include octoprint_sandtable/static *`)
- [ ] GitHub Action that builds the plugin on a version tag and attaches the zip to a Release

## Later
- [ ] Let's see if we can better match the look-and-feel of the rest of octoprint to make the plugin look like it belongs and is not shoe-horned in
- [ ] New pattern with src/js/patterns/Karesansui.mjs; we might have to really flesh everything out to make it work
- [ ] "Fill the table" option, like sandify.org: let patterns use the whole rectangular drawing area instead of leaning round. Any point that would leave the table is clamped so the ball hugs the perimeter and stays inside (rather than blocking the send). Could also offer scale-to-fill. Would replace/relax the current out-of-bounds block
- [ ] Sidebar "print me something" button that generates a pattern and starts a print
- [ ] Random / composed pattern generator (randomize pattern parameters within valid ranges, compose several patterns, stay on the table)
- [ ] New generative algorithms (flow fields, attractors, etc.), possibly AI-assisted
- [ ] Automatically start a new design when a print finishes (OctoPrint `PrintDone` event; needs server-side generation)
- [ ] Integrate with the Playlist tab (queue generated designs)

## Cleanup
- [ ] Pre-existing lint errors (~53) from `npm run lint`
- [ ] Optionally make the CLI (`sand-pattern.mjs`) support more than `circle`
