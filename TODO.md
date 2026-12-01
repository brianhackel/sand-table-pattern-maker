# TODO

Open work for the OctoPrint sand table plugin. Ask Claude "what's left?" and it will read this file.

## Next
- [x] Test **Send to OctoPrint** (upload + select) on the Pi, ideally with the printer disconnected or a virtual printer
- [x] Test **Send and Print** (upload, select, start) on the real table
  - If the upload fails, fall back to a `SimpleApiPlugin` endpoint in `octoprint_sandtable/__init__.py` that receives the G-code and starts the job
- [x] Make the send/download buttons look better (spacing between them is off)
- [x] Decide whether the bounds check should include a safety margin: decided the check is right as-is, no margin
- [x] the estimated print time seems to be off. i'm betting it's still calculated based on 4000 speed. (dropped: app already uses 2000; not pursuing)
- [x] make the "Pattern Output" section much slimmer so we can see all the controls and the pattern preview at the same time without scrolling.
- [x] remove the "Format" dropdown. the table will always be cartesian; that cannot change. likewise for the table size, speed and ball size. if they are static, perhaps we make a mouseover popup (like on a little circled 'i' or something) that shows these so a user can check them if necessary (and maybe it directs them where to go to change them) but we don't waste valuable real estate on information that literally never changes.
- [x] let's change the colors on teh buttons and add some emojis or informational icons. make it look more modern and usable. lose the instruction below the buttons about download and chrome - that's OBE.

## Packaging
- [ ] Release zip for Plugin Manager "install from URL" (add `MANIFEST.in` with `recursive-include octoprint_sandtable/static *`)
- [ ] GitHub Action that builds the plugin on a version tag and attaches the zip to a Release

## Later
- [x] (done on branch `gcode-file-preview`, tested on the Pi: eye button on each G-code row in OctoPrint's Files list via `octoprint_sandtable/static/js/sandtable_files.js` (Playlist-style template patch) → the app hides the input controls and shows the file with a "Previewing" banner and Done button; Send / Send and Print select the existing file, Download saves it as-is.) i wonder if there's a way to select one of the already uploaded gcode paths and be able to show the preview of what they'll do. i'm not sure how this would fit into the UI where the preview right now reflects what's selected in the "Pattern Input" section, but it would be really useful to be able to KNOW what a pattern looks like before printing rather than just guessing from its name - especially now that our generated patterns come with some really generic names.
- [x] Let's see if we can better match the look-and-feel of the rest of octoprint to make the plugin look like it belongs and is not shoe-horned in
- [x] New pattern Karesansui
- [x] "Fill the table" option: paths are always clamped to the table; a "Fill the table" checkbox scales the path uniformly to the table width (overflow is clamped onto the perimeter) and a "Stretch" sub-option scales x/y independently. (Implemented in `src/js/fitToTable.js`; needs a look on the real table)
- [ ] Sidebar "print me something" button that generates a pattern and starts a print
- [ ] Random / composed pattern generator (randomize pattern parameters within valid ranges, compose several patterns, stay on the table)
- [ ] New generative algorithms (flow fields, attractors, etc.), possibly AI-assisted
- [ ] Automatically start a new design when a print finishes (OctoPrint `PrintDone` event; needs server-side generation)
- [ ] Integrate with the Playlist tab (queue generated designs)

## Cleanup
- [ ] Pre-existing lint errors (~53) from `npm run lint`
- [ ] Optionally make the CLI (`sand-pattern.mjs`) support more than `circle`
