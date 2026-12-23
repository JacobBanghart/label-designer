# AI agents

People increasingly ask an AI agent to "print shipping labels for today's
orders" or "make price tags for these 30 items". This page is for those
agents, and for people building them: how an agent can make a label in No BS
Labels without clicking through the editor, and hand it to a person to print.

The pieces, all static, with no server behind them:

1. [`/llms.txt`](#llmstxt), a short description of the app for language
   models.
2. [A JSON Schema](#the-label-format) for the label format.
3. [Label links](#label-links), `/app#label=...`, which open a label the
   agent wrote straight in the person's editor, with its merge data if it
   has any.
4. [WebMCP tools](#webmcp-tools-in-the-editor) in the editor, for an agent
   running in the person's browser, where the browser supports it.
5. [A command-line tool and MCP server](#command-line-and-mcp-server) that
   check and render labels to files on the person's own machine.

What we tried, what it cost and how real agents did with it:
[agents-investigation.md](agents-investigation.md).

What doesn't change: there is no backend and no account, the person's labels
and data stay in their browser, and **printing is always the person's call**.
An agent prepares a label; the person looks at it and presses Print. A link
cannot print, and there is no setting that makes it.

## llms.txt

[`/llms.txt`](../public/llms.txt) follows the [llms.txt](https://llmstxt.org)
convention: what the app is, where its pages and docs are, and a short
version of this page. Its links are relative, so it is right on any copy of
the app, not only nobslabels.com. It is not in the sitemap and not kept for
offline use; the app itself never reads it.

## The label format

A label is one JSON document: what **Export → JSON** writes and **Import**
reads. Its schema is published at
[`/schema/label-document.v1.json`](../public/schema/label-document.v1.json)
(JSON Schema 2020-12, `$id`
`https://nobslabels.com/schema/label-document.v1.json`). The TypeScript types
are `LabelDocument` and `Element` in
[`src/core/document.ts`](../src/core/document.ts).

```json
{
  "schemaVersion": 1,
  "name": "Order 1042",
  "sizeId": "4x6",
  "orientation": "portrait",
  "dpi": 203,
  "elements": [
    {
      "id": "to",
      "kind": "text",
      "x": 60,
      "y": 60,
      "widthPx": 692,
      "heightPx": 200,
      "rotation": 0,
      "text": "Ada Lovelace\n12 Example Street\nSpringfield",
      "fontSizePx": 48,
      "fontFamily": "sans-serif",
      "bold": false,
      "italic": false,
      "align": "left",
      "autoHeight": true
    },
    {
      "id": "order",
      "kind": "barcode",
      "x": 60,
      "y": 320,
      "widthPx": 692,
      "heightPx": 220,
      "rotation": 0,
      "symbology": "code128",
      "value": "ORDER-1042",
      "ecc": "M",
      "showText": true
    }
  ]
}
```

The rules that matter most:

- **Everything is in printer dots** at the document's `dpi`. Write 203: the
  editor converts a label to the person's printer resolution when it opens,
  so a 203 DPI label prints right on a 300 DPI printer without changes. An inch is `dpi` dots: a 4x6 label at 203 DPI is
  812 x 1218, a 2x1 is 406 x 203. `orientation: "landscape"` swaps width and
  height. Positions are the top-left of each element's box.
- **`sizeId`** names the stock: `4x6` (shipping), `4x4`, `4x3`, `3x2`,
  `2.25x1.25`, `2x1` (price tag), `1.5x1`, `1x1`, `round108`, `round144`,
  `receipt80`, `receipt58`, or a DYMO, Brother DK or Avery part number from
  the stock library (the schema lists them all). For anything else use
  `"custom"` with `customSize`, in inches:
  `{ "shape": "rect", "widthIn": 2.5, "heightIn": 1.5 }`.
- **Elements** are drawn in order, later ones on top: `text`, `rect`,
  `ellipse`, `line`, `arrow`, `freehand`, `image` and `barcode`. Everything is
  1-bit black on white.
- **Barcodes** are `code128`, `ean13`, `qr`, `code39`, `itf14`, `gs1_128`,
  `datamatrix` and `pdf417`. Check digits are verified, never added: an
  `ean13` value is a 13-digit EAN-13 or a 12-digit UPC-A with its check digit,
  an `itf14` is 14 digits. A box too small for its value is an error and
  won't print; 2 to 3 dots per bar scans well at 203 DPI.
- **Images** are PNG `data:` URIs, embedded in the label. The app's Content
  Security Policy blocks images from anywhere but the app's own site.
- **`id`** is optional at the top level; the app gives a label without one a
  new id.

The schema is stricter than the import check. Import refuses only what it
cannot open at all (not JSON, no `elements`, an unknown size, kind or DPI, a
newer format); a label that passes Import but not the schema can still draw
wrong. Write labels that validate against the schema.

A test ([`src/storage/labelSchema.test.ts`](../src/storage/labelSchema.test.ts))
keeps the schema in step with the code: every example and built-in template
validates against it and passes Import, and its lists of sizes, resolutions,
barcodes and fonts are the code's own.

### Labels that are already a PDF

A shipping label bought from a carrier or a marketplace usually arrives as a
PDF. Don't rebuild it: tell the person to open the editor and use **Import**
(or drop the PDF on it). The editor finds the label on the page (a 4x6 page,
or a letter page with the label in a corner), turns and scales it to fill the
label, and renders it at the printer's resolution so the barcode stays sharp.
On a new label, a PDF page the size of a smaller label (2.25 x 1.25 in, say)
sets the label to that size. A link cannot carry a PDF. Rebuild one as JSON only if the label needs
changing.

### Checking a label

Before handing over a link, check the label against the schema with any JSON
Schema 2020-12 validator, or with the [command-line tool](#command-line-and-mcp-server):
`node cli/label.mjs validate label.json --data data.csv`, which also checks
every barcode against every row of data. The editor checks the label again
when the link opens and says what is wrong.

### Examples

[`examples/`](../examples) has complete labels to start from:

- [`order-label.json`](../examples/order-label.json): a 4x6 order label of
  text, boxes and a rule.
- [`price-tag-2x1.json`](../examples/price-tag-2x1.json): a 2x1 price tag
  bound to merge data, with
  [`price-tags.csv`](../examples/price-tags.csv) to fill it.
- [`calibration-4x6.json`](../examples/calibration-4x6.json): a target for
  checking a printer's alignment.

### Many labels from data

Text and barcode elements can take their value from a column of merge data
with `"binding": "<column name>"`; the element's own `text` or `value` is what
shows without data. The data itself is not part of the label: it travels next to it. Either
send the CSV in the same link (see [Merge data in a link](#merge-data-in-a-link)),
or send the template as a link and the data as a file the person loads with
**Import** (CSV, Excel or OpenDocument; it appears in the **Data** tab). Print
prints a label per row.

## Label links

```
https://nobslabels.com/app#label=<payload>
```

Opening a label link adds the label it carries to the person's library and
opens it in the editor, with the same message an imported file shows.

- **It never replaces a label.** If a label with the same `id` is already
  there and identical, that one opens rather than a duplicate; if it differs,
  the link's label is added as a copy and the other is left alone.
- **It is checked like an imported file**, by the same code
  (`parseLabelFile` in [`src/storage/local.ts`](../src/storage/local.ts)). A
  damaged, invalid or oversized link shows an error and changes nothing.
- **It is read once.** The `#label=` part is removed from the address bar
  before anything else, so reloading, bookmarking or going Back doesn't add
  the label again.
- **It stays private.** Browsers never send the part after `#` to the server,
  and the app opens links offline too.
- **It never prints.** The person checks the label and presses Print.

### Payload format

The payload is one of:

| Form       | Payload                                       |
| ---------- | --------------------------------------------- |
| Compressed | `z.` + base64url( deflate-raw( UTF-8 JSON ) ) |
| Plain      | base64url( UTF-8 JSON )                       |

- **base64url** is RFC 4648 section 5 (`-` and `_` instead of `+` and `/`).
  Padding (`=`) is optional.
- **deflate-raw** is raw DEFLATE, RFC 1951, with no zlib or gzip header: what
  `CompressionStream("deflate-raw")`, Node's `zlib.deflateRawSync` and
  Python's `zlib.compress(data)[2:-4]` produce. `.` is not a base64url
  character, so the `z.` prefix can't be mistaken for a plain payload.
- **The JSON is a label document** as described above, at most **256 KB**
  once decoded. Compressed links are inflated as a stream and refused the
  moment they pass that, so a small link can't expand into a huge one.

Use the compressed form: the 3 KB order example makes a link of about 840
characters.
Keep links short anyway. Browsers accept very long addresses, but chat apps,
mail clients and QR codes do not, and a label with large images belongs in a
file.

### Merge data in a link

A link can carry the label's merge data as well, as CSV:

```
https://nobslabels.com/app#label=<payload>&data=<payload>
```

- **`data`** is encoded exactly like `label` (`z.` + base64url of raw
  DEFLATE, or plain base64url), but holds **CSV text** in UTF-8: a header
  row of column names, then one row per label. Comma, semicolon or tab
  separated; quote fields with `"` as usual.
- **It is read like an imported CSV file**, by the same parser, so the same
  rules apply: blank or duplicate headers are renamed, and a file with headers
  but no rows is refused. Column names match `binding` ignoring case and
  surrounding spaces.
- **Its own cap is 256 KB** once decoded, inflated as a stream like the label.
- **All or nothing.** If either part is damaged, too large or invalid, nothing
  opens and an error says which part. Data without a label is refused.
- **It never replaces data.** The label opens as a new label with this data.
  If the same label is already saved with different data, the link's label
  is added as a copy and the saved one keeps its data.

The 2x1 price-tag example with its 3-row CSV makes a link of about 700
characters. Data with hundreds of rows is better sent as a file.

### Making a link

From this repository, with Node 18 or later:

```sh
node scripts/label-link.mjs examples/order-label.json
node scripts/label-link.mjs - < label.json
node scripts/label-link.mjs label.json --origin https://labels.example.com --plain
node scripts/label-link.mjs examples/price-tag-2x1.json --data examples/price-tags.csv
```

`--origin` points the link at another copy of the app (a self-hosted one);
`--plain` skips compression; `--data` adds a CSV of merge data and warns when
a `binding` names no column in it.

Without the repository:

```js
// Node
const zlib = require("node:zlib");
const pack = (text) => "z." + zlib.deflateRawSync(Buffer.from(text)).toString("base64url");
const link = `https://nobslabels.com/app#label=${pack(JSON.stringify(label))}`;
// With merge data: link + `&data=${pack(csvText)}`
```

```python
# Python
import base64, json, zlib
data = json.dumps(label).encode()
payload = base64.urlsafe_b64encode(zlib.compress(data, 9)[2:-4]).decode().rstrip("=")
link = "https://nobslabels.com/app#label=z." + payload
```

```js
// In a browser
const bytes = new TextEncoder().encode(JSON.stringify(label));
const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
const zipped = new Uint8Array(await new Response(stream).arrayBuffer());
let binary = "";
for (const byte of zipped) binary += String.fromCharCode(byte);
const base64 = btoa(binary);
const payload = base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const link = `https://nobslabels.com/app#label=z.${payload}`;
```

The editor's own encoder and decoder are in
[`src/storage/labelLink.ts`](../src/storage/labelLink.ts).

### What a crafted link can do

A link is a label from whoever sent it, so the person should look before they
print, as with any file. Beyond that, a link can only add one label (and its
data) to the library: it can't overwrite or delete a label, print, read the person's other
labels or data, or make the page contact another server (the Content Security
Policy allows only the app's own site).
Opening the same bad link twice does nothing more than opening it once.

## WebMCP tools in the editor

[WebMCP](https://github.com/webmachinelearning/webmcp) lets a web page offer
tools to an AI agent running in the same browser. It is a W3C community group
draft, not a standard, and as of December 2026 only Chrome has it, in an
origin trial or behind `chrome://flags/#enable-webmcp-testing`. Where the
browser has it (`document.modelContext`, or the older
`navigator.modelContext`), the editor registers these tools:

| Tool             | What it does                                                           |
| ---------------- | ---------------------------------------------------------------------- |
| `get_label`      | The open label's JSON, size in dots, merge data columns and problems   |
| `open_label`     | Opens a label JSON (and optional CSV) as a new label, as a link does   |
| `set_label_size` | Changes the stock (`sizeId` or `customSize`) and orientation           |
| `add_text`       | Adds a text box, optionally bound to a data column                     |
| `add_barcode`    | Adds any barcode the app makes; refuses bad check digits or tiny boxes |
| `add_qr_code`    | Adds a QR code                                                         |
| `set_merge_data` | Replaces the open label's merge data with CSV                          |
| `export_file`    | Downloads PNG, PDF, ZPL or JSON, as the Export menu does               |

- **There is no print tool**, on purpose. The person presses Print.
- **Every change shows on screen and can be undone**: each tool goes through
  the same editor actions as a click, with a notice saying an agent made the
  change.
- **In any other browser it costs nothing**: the tools are a separate file
  loaded only when the browser has WebMCP.
- Tool results are JSON text: `{"ok": true, ...}` or
  `{"ok": false, "error": "..."}`, with a reason the agent can act on.

The tools are in [`src/webmcp/tools.ts`](../src/webmcp/tools.ts). Everything
that depends on the browser API, which still changes every few Chrome
releases, is in [`src/webmcp/adapter.ts`](../src/webmcp/adapter.ts).

## Command line and MCP server

For an agent running on the person's own machine, [`cli/`](../cli/README.md)
has a command-line tool and a stdio MCP server built on the editor's own
code. From a checkout of this repository:

```sh
node cli/label.mjs validate label.json --data data.csv
node cli/label.mjs render label.json --data data.csv --format zpl --out labels.zpl
node cli/label.mjs link label.json --data data.csv
node cli/label.mjs mcp
```

It renders PNG, PDF, ZPL, TSPL and ESC/POS files and makes label links. It
only writes files: it never prints, never opens a network connection and
never overwrites a file unless told to.
