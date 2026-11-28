# PhiL

A text language for writing Phigros charts. Compiles to `chart.json`, which Re:PhiEdit opens without complaint.

Dragging judge lines around in RPE and lining them up to beats eats an afternoon. PhiL is one line per beat: you type the notes, write the line movement as event rows, compile, then open it in RPE for the fine-tuning.

```
@meta bpm 174 level 15 name "demo"
@line L0 z 0
@use L0

[0:0]
Q0.5 / E0.9
[0:1]
R0.2+2

@L0.mv [0:0] 0.5,0.5 lin 0
@L0.mv [0:1] 0.5,0.1 io 2
```

Four letters, four RPE note types: `Q` blue (Tap), `W` yellow (Drag), `E` red (Flick), `R` hold. Position goes right after the letter, normalized 0–1.

Full syntax is in [SPEC.md](SPEC.md) (Chinese). [CHEATSHEET.md](CHEATSHEET.md) is the one-pager: coordinate conversion, timing, batch generation, judge-line movement templates.

## Usage

```
python phil.py build examples/demo.phil          # writes examples/demo.json
python phil.py build x.phil -o out/chart.json    # explicit output path
python phil.py build x.phil --check              # compile only, no file
python phil.py build x.phil --preview            # also drops a double-clickable html
python phil.py build x.phil --serve --port 8123  # serve + live reload on save
python phil.py pec examples/demo.phil            # extra: examples/demo.pec
python phil.py decompile chart.json -o chart.phil # json back to text
python phil.py slice chart.json --beats 8:16 --name cut -o lib/cut.phil
python phil.py build x.phil --phira             # zip that Phira imports locally
python phil.py editor examples/fun.phil         # opens the editor
python phil.py sync examples/demo.phil          # source beside the canvas
```

Audio is referenced with `@music "track.mp3"`, path relative to the chart file. `--phira` packs it with the images.

Tempo changes: `@bpm 240 @at [4:0]`, position in bar:beat. Event layers: `layer 2 { ... }`, up to 4. Judge lines take inline properties — `@line L0 z=3 group=1 cover=0 anchor=0.2,0.8 rotate=0`. Note suffixes cover `f` (fall speed multiplier), `t255,80,80` (tint), `T` (hit-fx tint), `j` (judge area), `h"file"` (hit sound).

Hand-writing dozens of bars is slow, so there's a second layer: `$x = 0.5` for variables, `(0.1 + $i * 0.02)` for expressions, `rep 16 { ... }` loops, `@grid 1/16` stepping, `@sec 12.5` to place by seconds, `@ease io` for a default easing, `@copy L0 as L1 mirror=1` to mirror a whole line, `Q0.1->0.9 by8` to lay a run of notes in one line. Details in the "expressions and variables" and "batch generation" sections of SPEC.

Function libraries live in `lib/` and are pulled in with `@import ../lib/std.phil`. Library files may only contain `she:(...)`; a note or judge line there is a hard error. Local definitions shadow the library ones.

Python 3 standard library only. No packages, no network, no environment variables.

`build.cmd` runs lint, unit tests and example compilation in one go.

## Look before you commit

`preview.html` is a zero-dependency page that reads RPE json and draws it at real coordinates. Drag the timeline, hit play.

```
python -m http.server 8123
# http://127.0.0.1:8123/preview.html?chart=examples/demo.json
```

Double-clicking the html works too, except `file://` blocks fetch, so you have to drag the json into the page. Judge-line position, rotation and opacity match, and so do note landing points — faster than installing RPE.

The toolbar is for slicing: hold Shift and drag a range on the timeline, pick the judge line and a function name, hit "save to library" and it writes `she:(...)` into the `.phil` you point at. When the browser refuses a file picker it falls back to a download — drag the file back into `lib/`. Want to paste into an existing library instead, use "copy code".

## Source beside the canvas

`python phil.py sync examples/demo.phil` compiles the chart, drops a `demo.map.json` next to it, and opens a two-pane page: the `.phil` on the left, the canvas on the right. Hit play and the line that produced whatever is on screen lights up — a note flashes as it lands, an animation stays lit for the whole span it runs. Click a line to seek the canvas to that beat.

```
python phil.py sync x.phil                        # port 8126, opens Edge
python phil.py sync x.phil --port 8130 --no-open
# http://127.0.0.1:8126/sync.html?chart=examples/demo.json&beat=8
```

The map is a sidecar, not a root key in the chart: RPE and Phira both choke on unknown keys. Each entry is the 1-based line the note or event came from. A loop points every copy at its template line, a macro body at the call site, an `@copy` at the copy directive — always the line you'd actually go fix.

`editors/vscode/` has a TextMate grammar for `.phil`: directives, time heads, note letters, attributes, easing names, macros and comments all get scopes, plus bracket matching and 18 snippets. Build and install:

```
cd editors/vscode
npx @vscode/vsce package --no-dependencies
code --install-extension phil-0.1.0.vsix
```

## Editor

`python phil.py editor examples/fun.phil` opens a local window. Drag judge lines on the canvas, drop notes, edit event end values. On save the backend decompiles the in-memory json back to `.phil` and recompiles it, which proves it didn't write anything broken. `编谱器.cmd chart.phil` does the same by double-click.

- Drag a line: pull it, which edits the mx/my end value of the segment at the current beat. With a line selected you can switch event layer 0–4 on the right.
- Shift + click empty space: drop a note at the pointer, type decided by `q/w/e/r` in the header. Grid snap down to 1/16.
- Select: click, or drag a box on empty space. Drag a group to change x, Ctrl+C/V to copy-paste, mirror button on the right, Delete to remove. With several selected, "align X" pulls them to the first note's x and "snap beat" rounds times to the grid.
- Single-note panel: type, x, y, v, a, s, f, hold length, tint, fake note. "Apply" ignores non-numeric input.
- Hold tails: drag the tail endpoint, snaps to grid.
- "New" in the header: name and BPM, writes a minimal template next to the chart and switches to it.
- Every row in the event list has an editable end-value box, Enter applies.
- Undo stack is 60 deep. Header buttons or Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y.
- Add `?beat=300` to the URL to open at beat 300.
- The BPM panel lists tempo points; "+ tempo" inserts one, saved as `@bpm ... @at`.
- Play advances by BPM segment. Drag the bottom timeline to move; seconds and beats both shown.

Saving goes through decompilation, so comments and function names are gone and macros are expanded into concrete statements.

## Player

`python phil.py player examples/message骨架.json` serves a local page that runs the chart like the game does: notes falling, judge lines moving and rotating, combo and score, hit rings. Pass a `.phil` and it compiles first.

```
python phil.py player examples/demo.json              # opens the browser
python phil.py player x.phil --port 8125 --no-open    # serve only
# http://127.0.0.1:8125/player.html?chart=examples/demo.json&beat=60
```

- Autoplays on open (the audio track is muted throughout, which sidesteps the browser autoplay block). `?gate=1` makes it wait for a click.
- Bottom bar: play/pause, restart, speed (1× / 1.5× / 2× / 0.5×), scrubber, time, fullscreen.
- `?beat=<second>` starts at that second — handy for dense sections.
- The chart is not Phira's package format, no client needed. Everything goes through `chart.json`.

Rendering is [kipphi-player](https://github.com/Team-Zincs/kipphi) (MIT), which eats RPE's `judgeLineList` natively. `player_assets/` holds its placeholder textures and click sounds — the `click/hold/flick/drag` set is from Kipphi's official textures (Zes-M-Young, CC BY-NC-SA 4.0), local preview only, not the official Phigros skin. The hit ring is drawn at runtime, replacing the watermarked one that shipped in the package.

Rebuild after changing rendering:

```
cd player_src
npm install
npm run build      # esbuild on entry.ts, then patch.mjs rewrites two literals
```

`patch.mjs` does exactly two replacements: judge-line default color to neutral white, and the combo caption `KIPPHI` to `COMBO`. `shot.mjs` / `probe.mjs` / `fps.mjs` are dev scripts that drive the local Edge through playwright-core for screenshots, control checks and frame timing — not needed to run the player.

Measured here (Edge, 1500×1000): the 777-note skeleton chart holds 47–54 fps in dense sections. Play, pause, restart, scrubbing and speed switching were all checked. Real Phira client behavior is untested.

## What comes out

Root structure follows RPE's `judgeLineList`: `META`, `BPMList`, `judgeLineList`, `timeTags`. `META.RPEVersion` is pinned at 160; field names and easing numbers come from Phira's docs on RPE 1.4.x.

Every event channel of a judge line gets padded into a continuous timeline: an anchor row from `-1000000` in front, out to `100000` behind, gaps filled with the previous end value. RPE resolves each event by finding the first matching interval — without the padding a gap falls back to 0 and the line snaps to the top-left corner.

## What it does and doesn't

Does: multiple judge lines (including parented), five event channels plus a separate scale channel per line, event layers 0–4, back-side notes, fake notes, note properties `v/y/a/s/f/t/T/j/h`, `she:(...)` for reusing a stretch of choreography, `[bar:beat]` and `+n` timing, variables and expressions, `rep` loops, grid stepping, second-based placement, default easing, whole-line copy/mirror, note runs, and a PEC side-output.

Doesn't:

- `attachUI`, judge-line textures, hit effects and bezier easing are not in the syntax. Those field names differ between RPE versions and none of it was verified on a real build, so defaults stay.
- `extended.scaleX/scaleY` is emitted in the right shape, but whether Phira honors it is untested.
- Function arguments cannot contain spaces. Passing `"a song"` needs a different tokenizer, which isn't done.
- Judge-line textures are hardcoded to `line.png`; the chart's folder must have it or RPE draws the line blank.

## The PEC path

`phil.py pec` emits Phira's PE format: an offset on the first line, `bp` rows for BPM, events as `cp/cm`, `cd/cr`, `ca/cf`, `cv`, notes as `n1`–`n4`, times in 1/32 beats. Coordinates convert from RPE's ±675/±450 to PEC's 2048×1400, angles flip sign (PEC counts clockwise as positive).

Three hard limits, written down so nobody trips on them later:

- PEC movement has a single synchronized easing (`cm`). When X and Y easings differ, X wins and Y's shape drifts a little.
- Speed events have no easing. Each segment's start is written as an instantaneous `cv`; a `1.0` multiplier maps to `10.000`.
- PEC subtracts 175 ms from the offset when reading. That 175 is not added back on output, so the result is off by that much.

Over 30 judge lines is a hard error — PEC can't hold them.

## Not verified

The json passes 73 unit tests (field completeness, timeline continuity, coordinate conversion, note properties, macro expansion, expressions, loops, runs, whole-line copy, extended, PEC output, source-line mapping, error paths) and positions were eyeballed through `preview.html`. It has never been opened in real RPE — RPE was installed on this machine once and then removed, because the community installer scatters files into the D: root and bundles a JDK.

`sync.html` was checked with headless Edge screenshots and pixel sampling — note lines, span events, follow scrolling and click-to-seek all line up — not hand-driven in a real window.

The VS Code grammar was validated by tokenizing the six example charts offline (`vscode-textmate` + `oniguruma`, no uncovered lines) and by inspecting the packaged vsix; it has not been installed into a live VS Code. If a scope looks off afterwards, the `name` in `syntaxes/phil.tmLanguage.json` is what to change, and the scope table is in `editors/vscode/README.md`.

First time using it, build an 8-beat throwaway chart and confirm judge-line positions and note heights look right.

If judge lines turn invisible, check for a missing anchor row on the `al` channel. If notes pile up in the middle, check whether `@use` is missing.

## Files

```
phil.py        the compiler, one file
test_phil.py   unit tests
SPEC.md        syntax spec (Chinese)
CHEATSHEET.md  one-pager: workflow, coordinates, timing, batching, line movement templates (Chinese)
preview.html   zero-dependency chart preview
sync.html      code-and-canvas page, fed by `phil sync`
editors/vscode/  TextMate grammar, snippets, language config for `.phil`
editor.html    editor front end, zero-dependency (backend lives in phil.py)
player.html    player page (Phira-style, controls at the bottom)
player.bundle.js  player bundle, built by esbuild, works offline
player_src/    player source (entry.ts) and build scripts; node_modules not committed
player_assets/ placeholder textures, click sounds, info.yml
编谱器.cmd      double-click to open the editor
build.cmd      lint + test + compile examples
examples/      demo.phil (full syntax tour), fun.phil (28-beat short chart),
               message骨架.phil (20 lines, 777 notes, stress), message三线.phil (777 notes,
               3 main lines + 3 short judge lines, short ones scaled to note width with fade),
               plus their json and pec
```

## License

Code is Apache-2.0, see [LICENSE](LICENSE). Ship [NOTICE](NOTICE) with it — that's where kipphi-player's MIT notice and copyright line live, and MIT requires them.

`player_assets/` is not under Apache-2.0: those textures and sounds come from Kipphi's official assets (Zes-M-Young), CC BY-NC-SA 4.0 — non-commercial, attribution required, derivatives under the same license. Commercial use means talking to the original author. `player.bundle.js` is a build that embeds the MIT code, so NOTICE applies there too.

If you fork and modify `phil.py`, `editor.html` or similar, mark the file as changed. Apache-2.0 §4(b) asks for it, and it isn't optional.
