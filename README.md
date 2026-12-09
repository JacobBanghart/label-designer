# No BS Labels

A browser-based, label-size-aware canvas editor for thermal printers.

![No BS Labels editing a 4x6 shipping label, with the 1-bit view
in the sidebar](docs/screenshot.jpg)

## Why

Most tools for laying out shipping/product labels fall into one of two
buckets: label software that isn't really a drawing tool (rigid templates,
no freeform layout), or drawing tools that don't know anything about label
stock (no fixed physical dimensions, no print-safe pixel grid). Label
Designer is closer to the second kind, an Excalidraw-style freeform canvas,
but built around a fixed physical label size from the start, so what you lay
out is exactly what a thermal printer will produce, at its native
resolution.

It's pure client-side: no backend, no accounts, no server-side storage. After
the first visit a service worker keeps the app on the device, so it opens
instantly and works offline; new versions download in the background and an
open tab offers "Reload" rather than switching by itself.
Everything you design lives in your browser.

## Status: MVP

Currently supported:

- Common label sizes (4"x6", 4"x4", 4"x3", 3"x2", 2.25"x1.25", 2"x1",
  1.5"x1", 1"x1", 1.08"/1.44" round) plus any custom size in inches or mm,
  rectangular or round, with optional rounded corners. Artwork is clipped to
  the die-cut so nothing prints onto the backing liner
- A searchable **stock library** (Size → Browse label stock…): DYMO
  LabelWriter (30252, 30256, 30323, 30330, 30334, 30336, 99010, 99012,
  1744907), Brother DK (DK-1201, 1202, 1208, 1209, and DK-2205/2210
  continuous), Zebra direct-thermal rolls by part number, and Avery sheets.
  Find stock by part number, brand, use or size. Every size is checked
  against the maker's own template, driver or catalogue, cited in
  `src/core/stockLibrary.ts`
- **Sheet labels** for office printers: Avery 5160/8160, 5161, 5162,
  5163/8163, 5164, 5167, 5195 and 22806 on US Letter, and L7160, L7161,
  L7163, L7165 and L7173 on A4. Choosing one sets the label size. Print fills
  the sheet with bulk rows or copies, starting at any position so a partly
  used sheet gets used up. Each label lands at its exact place on the page.
  Print at 100% ("Actual size"), never "Fit to page", and run the
  alignment test on plain paper first
- 203 or 300 DPI per label, to match the printer; switching converts the
  design so it prints at the same physical size
- An orientation toggle that swaps width/height (e.g. 4x6 -> 6x4), changing
  the actual output dimensions, not just the editing view
- Rotatable text elements, with drag/resize/rotate handles and a property
  panel (font, size, alignment, bold/italic, layer order)
- Drawing tools: rectangle, ellipse, line, arrow, and a freehand pen, all
  drag-to-draw with a live preview. Outline or solid fill, adjustable stroke
  width, corner radius, and arrowhead size
- Snapping with alignment guides — to label edges and center lines, and to
  other elements' edges and centers. Hold `Alt` while dragging to suspend it
- Multi-select by shift-click or rubber-band drag, with align and distribute
- Undo/redo, with drag gestures collapsed into a single history step
- Zoom and pan the way design tools do: `Ctrl/Cmd`+scroll or a trackpad pinch
  zooms at the pointer; scrolling, a two-finger drag or `Space`+drag pans. A
  scroll that starts on the selected text resizes its type instead, and keeps
  doing so until the wheel rests, so a pan never turns into a resize halfway
- A live 1-bit view showing exactly what the printer will burn
- A built-in **Test pattern** — a tonal ramp plus an 11-step wedge, for checking
  how grays survive 1-bit conversion at your printer's darkness setting
- Image import — drop a file on the label, paste one (`Ctrl+V`, e.g. a
  screenshot), or use the Image button. Choose hard-threshold rendering for
  logos and line art, or Floyd-Steinberg dithering for photographs, with an
  invert toggle. Images keep their proportions when resized, from any handle
  or the Width/Height fields; hold `Shift` while dragging, or open the lock
  beside Width/Height, to stretch one
- **PDF import** — drop, paste or pick a PDF (say, a shipping label bought
  elsewhere) and page 1 is cropped to its printed content, turned 90° when that
  fits the label better, and re-rendered at the label's exact device resolution
  so barcodes stay crisp. A letter page with a 4×6 label in one corner just works
- Export as **PDF** (print-ready, exact physical size), **PNG** (1-bit at native
  resolution), **ZPL** (a `.zpl` file for Zebra printers, with your ZPL printer
  settings; a merge run exports every record into one file), or **JSON** (the
  design, for re-import). All of them go through the same rasterizer as
  printing, so an exported file is what the printer receives
- A library of named labels — create, duplicate, switch, delete — in its own
  Labels tab with thumbnails and a filter, and a Labels menu in the header for
  switching from anywhere. Autosaved continuously, so there is no save button
  to forget. Deleted labels stay in **Recently deleted**, with their data, until
  ten more go. Plus JSON export/import
- A **Layers** list of every element, top of the stack first: pick ones that
  are covered or too small to click, and drag to change their order
- **Direct USB printing** for TSPL printers (Chrome/Edge) — no print dialog, no
  CUPS, no vendor driver, with darkness, speed, rotation and registration offset
  under your control. ZPL (Zebra) and ESC/POS (receipt printers) too, verified
  in software but not yet on a printer. See [docs/direct-usb.md](docs/direct-usb.md)
- **Serial-port printing** (Chrome/Edge) for printers that show up as a COM
  port: USB serial, Bluetooth, or a vendor's virtual COM port. Same languages
  and settings as USB, with a baud rate setting. Verified against a simulated
  port, not yet on a printer
- Printing via the browser's native print dialog, for everything else, with
  each page exactly the label's size
- **Windows** gets its own options, because direct USB does not work there: see
  [Printing from Windows](#printing-from-windows) below
- **Barcodes and 2D codes** — Code 128, GS1-128, Code 39, EAN-13 / UPC-A,
  ITF-14, QR, Data Matrix and PDF417, encoded in the app itself with every bar
  a whole number of printer dots. Check digits and GS1 Application Identifiers
  are validated as you type; a value that cannot be encoded refuses to print
  rather than printing a code that will not scan
- **Bulk labels** — bind text or a barcode to a variable, fill the values by
  hand or from a CSV or spreadsheet (Excel .xlsx or OpenDocument .ods; you
  choose the sheet if there are several), step through the records on the
  canvas, and print the whole run in one go. Spreadsheet cells come through
  as the spreadsheet shows them: dates, leading zeros and currency
  formatting are kept. Formulas are never run; their last saved results are
  used

> **Round label dimensions are unverified.** They map to the Rollo driver's
> `Round108` / `Round144` media options, read as 1.08" and 1.44" diameters.
> That reading is inferred from the option names, not measured. Check against
> your stock before a real run, and correct `LABEL_SIZES` in
> `src/core/label.ts` if it is wrong.

### Units and precision

Positions and sizes can be typed directly in the inspector, in inches,
millimetres, or device pixels — pick with the Units control in the toolbar.
Font sizes are in points, as type conventionally is.

Geometry is always _stored_ in device pixels at the label's DPI, and converted
only for display, so switching units never rewrites your document or
accumulates rounding drift.

### Keyboard

Press `?` in the app, or the `?` button in the toolbar, for the same list.

| Key                                        | Action                             |
| ------------------------------------------ | ---------------------------------- |
| `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z`          | Undo / redo                        |
| `Ctrl/Cmd+S`                               | Save now (it also saves as you go) |
| `Ctrl/Cmd+C` / `Ctrl/Cmd+X` / `Ctrl/Cmd+V` | Copy / cut / paste elements        |
| `Ctrl/Cmd+V` with an image or PDF copied   | Import it                          |
| `Ctrl/Cmd+D`                               | Duplicate selection                |
| `Delete` / `Backspace`                     | Delete selection                   |
| `Enter` on the canvas                      | Edit the selected text             |
| Scroll over selected text                  | Resize the type                    |
| `Tab` / `Shift+Tab` on the canvas          | Select the next / previous element |
| `Ctrl/Cmd+A`                               | Select all                         |
| `Shift`+click                              | Add/remove from selection          |
| `Escape`                                   | Deselect                           |
| Right-click, `Shift+F10` or `Menu`         | Commands for the selection         |
| Arrow keys                                 | Nudge by one device pixel          |
| `Shift` + arrows                           | Nudge by ten                       |
| `Ctrl/Cmd+]` / `Ctrl/Cmd+[`                | Bring forward / send back          |
| Hold `Alt` while dragging                  | Suspend snapping                   |
| Hold `Shift` while rotating                | Rotate freely, without 15° steps   |
| Hold `Shift` while resizing an image       | Stretch it out of proportion       |
| Hold `Shift` on a shape or text corner     | Resize it in proportion            |
| `Alt+↑` / `Alt+↓` on a saved label         | Reorder the label list             |
| `Alt+↑` / `Alt+↓` in Layers                | Bring forward / send back          |
| `V`                                        | Select/move tool                   |
| `T`                                        | Add text and type it               |
| `R` / `O`                                  | Rectangle / ellipse                |
| `L` / `A`                                  | Line / arrow                       |
| `P`                                        | Freehand pen                       |
| Click, or `Enter`, with a shape tool       | Place a shape without dragging     |
| Scroll anywhere but selected text          | Pan the view                       |
| `Shift`+scroll                             | Pan sideways                       |
| Hold `Space` and drag                      | Pan the view                       |
| Right- or middle-drag                      | Pan the view                       |
| `Ctrl/Cmd`+scroll, or pinch                | Zoom at the pointer                |
| `Ctrl/Cmd++` / `Ctrl/Cmd+-` / `Ctrl/Cmd+0` | Zoom in / out / fit                |
| `?`                                        | Show these shortcuts               |

## Self-hosting

The build is a static bundle, so anything that serves files works. Whatever
you use, carry over the security headers (including the CSP), serve `.mjs` as
JavaScript (pdf.js loads its worker as a module), cache `/assets/` forever and
revalidate the HTML pages. Both setups below already do.

The build has three pages: the landing page at `/` (`index.html`), the editor
at `/app` (`app.html`, served without the extension) and a not-found page
(`404.html`). Answer unknown paths with `404.html` and a 404 status, and
redirect the old `/why` to `/`, as both setups below do. `public/_redirects`
and `deploy/nginx.conf` hold the rules.

Set `SITE_ORIGIN` (for example `https://labels.example.com`) when you build
for a known address: the landing page then gets its canonical link and
absolute share-preview URLs, and the build writes a `sitemap.xml`. Without it
those are left out, which is right for an image anyone can serve anywhere.
Set `SITE_NOINDEX=1` for a test or staging copy: every page gets a robots
`noindex` tag and no sitemap is written, so it stays out of search results.

A browser that already has saved labels skips the landing page and goes
straight to `/app` (`public/skip-to-app.js`), unless it came from a link on
the site or the address ends in `?home`.

`/hosting.json` is optional. A host that sponsors the public instance writes
`{"sponsor":"ferrix"}` there, and the app then shows a "Hosting sponsored by"
line. Leave it out on your own copy; any 404 means "no sponsor". Donate links appear only once `DONATE_URL` in
`src/site/links.ts` is set.

### Cloudflare Workers

The public instance runs on Cloudflare Workers static assets. `wrangler.jsonc`
serves `dist/` with a single-page-app fallback, and `public/_headers` (copied
into `dist/` by the build) sets the headers. To run your own copy, change the
custom-domain route in `wrangler.jsonc` to your hostname (or remove `routes` and
set `workers_dev` to `true`), then:

```sh
vp build
npx wrangler deploy
```

CI does the same on every push to `main`, with a `CLOUDFLARE_API_TOKEN` that
may edit Workers scripts and Workers routes, plus `CLOUDFLARE_ACCOUNT_ID`.

### Docker

Every push to `main` publishes a ready image to GitHub's registry, as
`ghcr.io/jacobbanghart/label-designer` with the tags `latest`,
`sha-<commit>` and, for releases, the version (`1.2.3`):

```sh
docker run -p 8080:8080 ghcr.io/jacobbanghart/label-designer:latest
```

Then open `http://localhost:8080`. To build it yourself instead:

```sh
docker build -t label-designer .
docker run -p 8080:8080 label-designer
```

The image is nginx on port 8080, running as a non-root user (uid 101). It
works with a read-only root filesystem as long as `/tmp` is writable (a
tmpfs), and needs no Linux capabilities. It has a `HEALTHCHECK`.

### docker-compose

No volumes and no settings are needed, because the app has no server-side
state at all:

```yaml
services:
  label-designer:
    image: ghcr.io/jacobbanghart/label-designer:latest
    ports:
      - "8080:8080"
    restart: unless-stopped
    read_only: true
    tmpfs:
      - /tmp
    cap_drop:
      - ALL
    security_opt:
      - no-new-privileges:true
```

That is `deploy/docker-compose.yml`, so from a checkout:

```sh
docker compose -f deploy/docker-compose.yml up -d
```

`scripts/container-smoke.sh <image>` checks a running image's headers and
routes; CI runs it before every publish.

**Hosting sponsor (optional).** With `HOSTING_SPONSOR=<id>` (lowercase
letters, digits and dashes) the container serves `/hosting.json` as
`{"sponsor":"<id>"}`, which the app reads to credit whoever sponsors that
copy's hosting. Leave it unset on your own server: the file is then absent.
`deploy/ferrix/compose.yaml` is the public copy's own stack, which sets it.

### Kubernetes

`deploy/kubernetes/label-designer.yaml` has a Namespace, Deployment,
Service, Traefik `IngressRoute`, and cert-manager `Certificate`. Point `image:` at wherever you publish the
image built from the repo-root `Dockerfile`, and adjust the hostname/issuer
to your own ingress setup.

## Local development

This project uses [Vite+](https://viteplus.dev) (the `vp` CLI), not plain
Vite, with Bun as the package manager.

```sh
vp install   # install dependencies
vp dev       # start the dev server
vp check     # format, lint, and type-check (add --fix to auto-fix)
vp test      # run tests
```

There is no separate ESLint, Prettier, Vitest config, or `tsc` step -- `vp
check` and `vp test` cover all of it. Please don't add them.

Note that Bun installs dependencies but does not run the build: `vp` is a
Node script, so the Docker build stage installs with Bun and then invokes it
under Node.

### Architecture

The pipeline is deliberately linear, and the middle step is the contract
everything else is built around:

```
LabelDocument  ->  MonoRaster (packed 1bpp)  ->  transport
                          |
                          +-- PdfTransport  (browser print dialog)
                          +-- WebUsbTransport  (direct USB: TSPL, ZPL or ESC/POS)
                          +-- WebSerialTransport  (the same, over a serial port)
                          +-- TextQueueTransport  (ZPL as page text, Windows)
```

`MonoRaster` is the canonical render artifact rather than a PNG or PDF,
because printer command languages ultimately want a bitmap. Terminating the
pipeline in an image format would mean retrofitting rasterization when a
direct-to-printer transport is added.

The rasterizer renders the document straight to a 2D context rather than
going through Konva, so it is a pure function of the document and testable
headlessly. Konva is only the editor's interaction layer. The cost of that
split is that the editor and the rasterizer must agree on geometry
independently -- `src/integration.test.ts` exists to catch it when they
don't.

### Storage

Designs live in `localStorage`, which browsers cap at roughly 5MB. Imported
images are downscaled to at most 1218px on their long edge — the printable
resolution of a 4×6 label at 203 DPI, so nothing visible is lost — but a
library with many image-heavy labels can still fill the quota. If a save
fails you get an explicit warning rather than silence; export the label to
JSON and delete something.

Storage belongs to one browser and one web address. To move every label (with
its merge data) and your saved templates to another browser, computer or
address, use **Labels → Backup → Export all labels**, then **Import backup…**
there. Importing merges: nothing you already have is overwritten, and a label
that differs from one you have comes in beside it as an "(imported)" copy.

## Examples

`examples/order-label.json` is a complete 4×6 order label — import it
with the Import button to see a realistic design. Exported labels are plain
JSON and can be committed, diffed, and shared.

## Tested printers

What has actually been printed on, and what has only been checked in software:

| Printer                                 | How                             | Status                                                                                                         |
| --------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Rollo (TSPL)                            | Direct USB                      | Tested on the printer                                                                                          |
| Brother MFC-L2710DW                     | Print dialog, 3×5 in and larger | Tested on the printer                                                                                          |
| Zebra and other ZPL printers            | Direct USB                      | Verified in software only (matches the Labelary ZPL viewer dot for dot); not yet tested on a printer           |
| ESC/POS receipt printers (80 mm, 58 mm) | Direct USB                      | Verified in software only (an independent ESC/POS parser rebuilds the same image); not yet tested on a printer |

Printed on something else? Please open an issue saying how it went.

## Privacy

No accounts, no analytics, no trackers, no third-party scripts. The app only
fetches its own files from the server it was loaded from (plus `/hosting.json`,
below); the Content Security Policy (`connect-src 'self'`) blocks anything
else. Labels live in this browser's `localStorage` on this device, and imported
images, PDFs and CSV files are read in the browser and never uploaded. The same
statement is on the landing page (`/`).

## Printing

Two routes, and the direct one is better where it works.

**Direct USB** speaks the printer's own language — TSPL, ZPL or ESC/POS —
straight to it over WebUSB. Nothing sits
between the app and the hardware, so the settings a driver would normally hide —
rotation, darkness, media gap, registration offset — are yours. Chrome/Edge
only, and on Linux the printer must be detached from the `usblp` kernel module
first. See [docs/direct-usb.md](docs/direct-usb.md).

**Print dialog** works everywhere and needs no setup, but every layer it passes
through is a layer that can alter your output.

Output is rendered as a 1-bit raster at the label's DPI: 203 (the resolution
of common desktop thermal printers, e.g. the Rollo) or 300. This is real, fixed-resolution
pixel data, not a vector page that gets rasterized at whatever resolution
the printer driver feels like.

**When the print dialog opens, you must set scale to "Actual size" / 100%.**
"Fit to page" looks harmless but silently rescales the image to fit
whatever page size the dialog thinks you're printing to — on a thermal
label this resampling ruins crisp text and turns fine detail into mush.
Always print at actual size / 100% scale, never "fit to page."

### Printing from Windows

Direct USB does not work on Windows for most label printers: Windows' own
printer driver holds them, and Chrome and Edge get "Access denied". The app
recognises this and offers what does work:

- **The print dialog with the printer's driver** (recommended). Set the paper
  size to your label in the driver's Printing preferences, then print at 100%.
- **Serial**, for printers that appear as a COM port.
- **A "Generic / Text Only" queue** for Zebra and other ZPL printers, which
  sends the label as ZPL text through a queue Windows already has. Opt-in,
  and **not yet tested on a printer**.

Replacing the printer's driver with WinUSB (Zadig) is not recommended: it
stops the printer working with everything else. None of the Windows routes
has been tested on a Windows machine with a printer yet; they are verified in
software. Details, setup steps and risks: [docs/windows.md](docs/windows.md).

## License

MIT — see [LICENSE](LICENSE).
