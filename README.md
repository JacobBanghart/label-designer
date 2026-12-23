# No BS Labels

A free label maker for thermal printers that runs in your browser. Design a
4x6 shipping label, a barcode or a sheet of product labels, and print it
on a Rollo, Zebra, Brother, DYMO or receipt printer. No account, no
install, no subscription, no ads.

**[Open the editor](https://nobslabels.com/app)** ·
[Run your own copy](docs/self-hosting.md) ·
[Contribute](CONTRIBUTING.md)

![No BS Labels editing a 4x6 shipping label](docs/screenshot.jpg)

## What it does

- **Exactly what the printer prints.** Every label has a fixed physical size
  and DPI (203 or 300), and the live 1-bit view shows the dots the printer
  will burn. Nothing is resampled on the way out.
- **Label stock built in.** Common thermal sizes, any custom size (round or
  with rounded corners), and a searchable library of DYMO, Brother DK, Zebra
  and Avery sheet stock, each checked against the maker's spec.
- **A real canvas.** Text, shapes, lines, arrows, a pen, images and layers,
  with snapping, align and distribute, multi-select and undo. See the
  [keyboard shortcuts](docs/keyboard.md).
- **Barcodes that scan.** Code 128, GS1-128, Code 39, EAN-13/UPC-A, ITF-14,
  QR, Data Matrix and PDF417, with every bar a whole number of printer dots.
  Check digits are validated as you type, and a value that can't be encoded
  won't print.
- **Shipping labels from a PDF.** Drop in the PDF you bought postage with; the
  label is cropped out, rotated to fit, and re-rendered at the printer's
  resolution so the barcode stays sharp.
- **Bulk labels.** Bind text or barcodes to columns of a CSV, Excel or
  OpenDocument spreadsheet and print the whole run, or fill a sheet of Avery
  labels starting at any position.
  Open a product export (Shopify, WooCommerce, or any list with a name and a
  price or SKU) on an empty label and it offers finished price labels.
- **Export** to PDF, 1-bit PNG, ZPL or JSON, all from the same renderer the
  printer uses.
- **Your labels stay put.** Autosaved in your browser, with a library,
  "Recently deleted", and a one-file backup to move everything to another
  computer.
- **Works offline** after the first visit, and installs as an app.
- **Nine languages:** English, Deutsch, Français, Español, Italiano,
  Nederlands, Português (Brasil), 日本語 and 简体中文.

## Printers

Two ways to print:

- **Direct USB or serial** (Chrome and Edge): the app speaks the printer's own
  language, TSPL, ZPL or ESC/POS, so darkness, speed, gap and offset are
  yours to set. No driver needed. See [docs/direct-usb.md](docs/direct-usb.md).
- **The print dialog**, for every other printer. Print at 100% ("Actual
  size"), never "Fit to page": scaling ruins thermal output.

Windows holds most USB label printers for its own driver, so direct USB
doesn't work there; the app offers the print dialog, serial, and a ZPL text
queue instead. See [docs/windows.md](docs/windows.md).

| Printer                                 | How                             | Status                                                             |
| --------------------------------------- | ------------------------------- | ------------------------------------------------------------------ |
| Rollo (TSPL)                            | Direct USB                      | Tested on the printer                                              |
| Brother MFC-L2710DW                     | Print dialog, 3×5 in and larger | Tested on the printer                                              |
| Zebra and other ZPL printers            | Direct USB                      | Matches the Labelary ZPL viewer dot for dot; untested on a printer |
| ESC/POS receipt printers (80 mm, 58 mm) | Direct USB                      | Tested on an Epson receipt printer                                 |

Printed on something else, especially a Zebra? [Send a printer report](https://github.com/JacobBanghart/label-designer/issues/new?template=printer-report.yml)
and say how it went. That is the most useful contribution there is.

## Privacy

Labels live in your browser's storage on your device, with no account.
Images, PDFs and spreadsheets you import are read in the browser and never
uploaded. There are no ads. In Chrome or Edge you can also keep your labels in
a folder you pick, such as one Google Drive or Dropbox syncs
([docs/folder-sync.md](docs/folder-sync.md)).

**The feedback form.** On nobslabels.com the Feedback button loads a survey
from PostHog, who also store the stats below. That is the only third-party
script, and it loads only when you press the button.

**Anonymous usage stats and crash reports.** We keep these to a minimum and
use them only to improve the app. nobslabels.com counts page views and which
of its main buttons get used. When you connect a printer or print, it sends the
printer's model ID (USB vendor and product), its language and connection, the
label size or preset, a range for the number of copies, whether it worked and
an error code. When the editor hits an error, it sends a crash report: the
error's type, where in the site's own code it happened (file, function, line
and column) and whether a print was running, never the error's message.
All of it carries the browser family, OS family and app version. Never label
content, file names, links, your IP address or a profile. One switch in the
editor's Printer tab turns it all off; browsers with Global Privacy Control
send nothing. [docs/telemetry.md](docs/telemetry.md) lists every field.

Copies you host yourself send nothing, unless their operator turns the stats
on with their own PostHog project ([docs/self-hosting.md](docs/self-hosting.md#printer-stats)).

## AI agents

An agent can write a label as JSON, checked against a
[published schema](https://nobslabels.com/schema/label-document.v1.json),
and give you a link that opens it in the editor:
`https://nobslabels.com/app#label=...`. The label stays in the link (the part
after `#` never reaches the server), opening it never replaces a label you
have, and nothing prints until you press Print. See
[docs/agents.md](docs/agents.md); the site's summary for language models is
at [/llms.txt](https://nobslabels.com/llms.txt).

## Run your own copy

It's a static site with no server-side state, and it sends no stats unless
you turn them on. The quickest way:

```sh
docker run -p 8080:8080 ghcr.io/jacobbanghart/label-designer:latest
```

Then open `http://localhost:8080`. Compose, Kubernetes, Cloudflare Workers
and plain static hosting are covered in [docs/self-hosting.md](docs/self-hosting.md).

## Known limits

- **Round label sizes are unverified.** The 1.08" and 1.44" round sizes are
  read from the Rollo driver's option names, not measured. Check them against
  your stock before a real run.
- **Translations are made by AI.** Fixes from native speakers are very
  welcome; see [CONTRIBUTING.md](CONTRIBUTING.md#translations).
- **Storage is per browser.** Browsers cap it at about 5 MB, and labels don't
  follow you to another browser or address unless you use Labels → Backup.

## Develop

```sh
vp install   # dependencies
vp dev       # dev server
vp check     # format, lint and type-check
vp test      # tests
```

The project uses [Vite+](https://viteplus.dev) (`vp`) with Bun. Start with
[CONTRIBUTING.md](CONTRIBUTING.md); how the pieces fit is in
[docs/architecture.md](docs/architecture.md). `examples/order-label.json` is a
complete 4x6 label you can import to play with.

## License

MIT. See [LICENSE](LICENSE).
