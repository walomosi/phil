# PhiL for VS Code

Syntax highlighting, bracket matching and snippets for `.phil`, the text chart
language that compiles to RPE json.

PhiL charts are plain text — one beat per line — so most of the work happens in
the editor. Without this extension every file is white on black: `@L0.mv` looks
exactly like `Q0.5`, and a stray `#` swallows half a line unnoticed. This
grammar gives the syntax its own colours and a few shortcuts for the boilerplate
you type on every chart.

## What gets coloured

| Piece | Example | Scope |
|---|---|---|
| Directives | `@meta` `@line` `@use` `@bpm` `@grid` `@sec` `@copy` `@import` | `keyword.control.directive.phil` |
| Beat heads | `[3:2.5]` | `constant.numeric.time.phil` |
| Relative time | `+0.5` on an event line | `constant.numeric.relative.phil` |
| Judge line names | `@L0.mv` → `L0` | `variable.other.line.phil` |
| Channels | `mv` `mx` `my` `rot` `al` `sp` `sx` `sy` | `support.function.channel.phil` |
| Note keys | `Q` `W` `E` `R` | `entity.name.tag.note.phil` |
| Note flags | `'` `?` | `keyword.operator.note-flag.phil` |
| Note attributes | `v2` `y40` `a160` `s0.9` `f2` `t255,80,80` `T0.8,1,1` `j0` `h"hit.wav"` | `support.type.property-name.note-attr.phil` |
| Hold length | `+2` after a position | `keyword.operator.hold.phil` |
| Easing codes | `lin` `io` `oq` `iocir` … all 30 | `support.constant.easing.phil` |
| Loops and blocks | `rep 16` `layer 2` `{ }` | `keyword.control.loop.phil` |
| Macros | `she:(blink L1)` | `entity.name.function.phil` |
| Math | `sin` `sqrt` `pi` `tau` | `support.function.math.phil` |
| Comments | `# …` | `comment.line.number-sign.phil` |

A `#` inside a quoted string stays a string — `@meta name "Song #2"` is not cut
in half.

## Snippets

Type the prefix and press Tab.

| Prefix | Expands to |
|---|---|
| `meta` | `@meta bpm 174 level 15 name "…"` |
| `metafull` | header plus charter, composer, meter |
| `line` / `linef` | `@line L0 z 0` / with `father` |
| `use` | `@use L0` |
| `mv` / `mvanchor` | `@L0.mv [0:0] 0.5,0.5 lin 0` |
| `al` / `rot` | alpha and rotation events |
| `rep` | `rep 8 { Q(0.1 + $i * 0.1) }` |
| `grid` / `sec` / `ease` | the matching directive |
| `def` / `call` | define and call a text macro |
| `copy` | `@copy L0 as L1 mirror=1 …` |
| `seq` | `Q0.1->0.9 by8` |
| `var` | `$base = 0.5` |

## Install

The extension is not on the marketplace. Two ways in:

1. **From the vsix** — `code --install-extension phil-0.1.0.vsix`
2. **By hand** — copy this folder to `~/.vscode/extensions/phil-vscode` (Linux,
   macOS) or `%USERPROFILE%\.vscode\extensions\phil-vscode` (Windows), restart
   VS Code.

To build the vsix yourself:

```
cd editors/vscode
npx @vscode/vsce package
```

## Colour it your way

Every scope above is a standard TextMate scope, so the colours come from your
theme. To change one, add to `settings.json`:

```json
"editor.tokenColorCustomizations": {
  "textMateRules": [
    { "scope": "entity.name.tag.note.phil", "settings": { "foreground": "#7fd1ff", "fontStyle": "bold" } },
    { "scope": "comment.line.number-sign.phil", "settings": { "foreground": "#5c6370" } }
  ]
}
```

## Limits

- Highlighting is single-pass regex, not a parser. A line that is already a
  syntax error may colour oddly — `phil build` is still the authority.
- `\xHH` escapes inside strings are left inside the string token, not decoded.
- Folding markers are not provided; braces already fold in VS Code.

## License

Apache-2.0, same as PhiL itself.
