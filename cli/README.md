# No BS Labels on the command line

A command-line tool and a local MCP server built on the editor's own code:
the same import check, rasterizer and printer encoders, so a file made here
is the file the editor would make. For agents and scripts running on the
person's own machine.

**It only writes files.** It never sends anything to a printer and never
opens a network connection. Images in a label are drawn only from `data:`
URIs; a URL or a path in a label is never fetched or read.

It is not published to npm. It runs from a checkout of this repository.

## Setup

Node 22.18 or later (Node strips the TypeScript types itself), and the
repository's dependencies:

```sh
git clone https://github.com/JacobBanghart/label-designer.git
cd label-designer
vp install          # or: bun install
node cli/label.mjs help
```

## Commands

```sh
# Check a label, and its merge data, the way the editor does.
# Prints JSON with errors and warnings; exits 1 if there are errors.
node cli/label.mjs validate examples/order-label.json
node cli/label.mjs validate examples/price-tag-2x1.json --data examples/price-tags.csv

# Render to a file: png, pdf, zpl, tspl or escpos.
node cli/label.mjs render examples/order-label.json --format zpl --out order.zpl
node cli/label.mjs render examples/order-label.json --format png --out order.png

# With merge data, one label per row in one file (PNG: a .zip of PNGs),
# or --record N for just that row.
node cli/label.mjs render examples/price-tag-2x1.json --data examples/price-tags.csv \
  --format pdf --out tags.pdf
node cli/label.mjs render examples/price-tag-2x1.json --data examples/price-tags.csv \
  --record 1 --format png --out first-tag.png

# A label link that opens the label (and its data) in the editor.
node cli/label.mjs link examples/price-tag-2x1.json --data examples/price-tags.csv
```

- The label is a `.json` file in the format in
  [docs/agents.md](../docs/agents.md), or `-` for stdin.
- `--data` takes CSV, Excel (`.xlsx`, `.xlsm`) or OpenDocument (`.ods`), read
  the way the editor's Import reads them (a workbook's first sheet with data).
- `--dpi 300` renders for a 300 DPI printer, converting the label as the
  editor does.
- `render` refuses, writing nothing, if any barcode on any label would print
  as nothing, and never replaces an existing file without `--force`.
- Printer settings are the editor's defaults: ZPL darkness 15 at 4 ips, TSPL
  density 8, speed 6 with a 3 mm gap, ESC/POS on 80 mm paper (58 mm for the
  `receipt58` size) with a cut. One copy each.

## MCP server

`node cli/label.mjs mcp` serves the same tools over stdio (JSON-RPC, one
message per line) to an MCP client such as a coding agent. For example, in a
client's MCP configuration:

```json
{
  "mcpServers": {
    "nobs-labels": {
      "command": "node",
      "args": ["/path/to/label-designer/cli/label.mjs", "mcp"]
    }
  }
}
```

| Tool               | What it does                                             |
| ------------------ | -------------------------------------------------------- |
| `get_label_schema` | The label JSON Schema, for writing a label               |
| `validate_label`   | Errors and warnings for a label and its merge data       |
| `render_label`     | Writes PNG, PDF, ZPL, TSPL or ESC/POS to `outFile`       |
| `make_label_link`  | A link that opens the label in the editor for the person |

Each takes the label as `label` (the JSON, inline) or `labelFile` (a path),
and merge data as `csv` (text) or `dataFile` (a path). Relative paths are
from the server's working directory. There is no print tool.

## Differences from the editor

- Text in the generic families (`sans-serif`, `serif`, `monospace`) is drawn
  with this machine's fonts, which may not be the browser's, so it can wrap a
  little differently. The bundled typefaces (Inter, Roboto Condensed and the
  rest) are the same files the editor uses.
- Files are rendered at the label's own `dpi` (usually 203). For a 300 DPI
  printer pass `--dpi 300` (`dpi` in the MCP tool): the label is converted
  the way the editor converts it when the person picks their printer's
  resolution. Don't just change `dpi` in the JSON; positions are in dots.
- Messages are in English only.

## How it works

`label.mjs` loads [`hooks.mjs`](hooks.mjs), which lets Node import the one
bundler-style import the app's sources use (the bundled fonts' `?url`), then
[`main.ts`](main.ts). The tools are in [`tools.ts`](tools.ts) and the MCP
server in [`mcp.ts`](mcp.ts), hand-written rather than on the MCP SDK to
avoid a dependency for about 250 lines. The canvas is `@napi-rs/canvas`, the
one the test suite already uses. Tests: [`cli.test.ts`](cli.test.ts).
