# Contributing

Thanks for helping. The most useful things, roughly in order:

1. **Printer reports.** Printed on a printer that isn't in the
   [tested list](README.md#printers)? Open an issue with the make and model,
   how you printed (direct USB, serial, print dialog), your OS and browser,
   and what came out. A photo helps. ZPL and ESC/POS printers are the big gap.
2. **Translation fixes** from native speakers. See [Translations](#translations).
3. **Bugs.** Open an issue with steps to reproduce. If a label is involved,
   attach its JSON (Export → JSON) or a cut-down copy.
4. **Code.** For anything bigger than a small fix, open an issue first so we
   can agree on the approach before you spend time on it.

## Ground rules

- **No accounts, no server-side state, and no third-party scripts beyond the feedback form.**
  The app is a static bundle; everything happens in the browser. Changes that
  break that won't be merged. The one exception is the anonymous
  usage and printer stats on the official site ([docs/telemetry.md](docs/telemetry.md)): a
  field goes on the allowlist (`src/site/telemetryEvents.ts`) and in that
  page, never anything from a label, and other copies send nothing.
- **Few dependencies.** It ships as one self-hosted bundle, so a small,
  well-tested implementation in `src/core/` beats adding a package. The
  barcode encoders are written in-house for that reason. Ask in an issue
  before adding a dependency.
- **Output is exact.** Everything is device pixels at the label's DPI (203 or
  300); inches and millimetres exist only in the UI. Never resample printer
  output.

## Setup

You need [mise](https://mise.jdx.dev) (or Bun and Node at the versions in
`mise.toml`) and the [Vite+](https://viteplus.dev) CLI, `vp`.

```sh
git clone https://github.com/JacobBanghart/label-designer.git
cd label-designer
vp install    # installs dependencies with Bun; run again after pulling
vp dev        # dev server with hot reload
```

Direct USB printing needs Chrome or Edge, and on Linux a udev rule; see
[docs/direct-usb.md](docs/direct-usb.md).

## Checks

```sh
vp check --fix   # format, lint and type-check, fixing what it can
vp test --run    # all tests
vp build         # production build
```

All three must pass before you open a pull request. There is no separate
ESLint, Prettier or `tsc`; `vp check` covers them, so please don't add them.
A pre-commit hook runs the checks and tests on staged files.

## Where things live

| Path                 | What                                                      |
| -------------------- | --------------------------------------------------------- |
| `src/core/`          | The document model, label sizes, barcodes: the contracts  |
| `src/raster/`        | Renders a document to a 1-bit `MonoRaster` (no Konva)     |
| `src/transports/`    | Sends a raster somewhere: PDF, USB, serial, ZPL text      |
| `src/editor/`        | Editing logic: operations, history, import, merge, export |
| `src/ui/`            | React components for the editor (`/app`)                  |
| `src/storage/`       | Saving, the label library and backups                     |
| `src/i18n/`          | The editor's translations                                 |
| `src/landing/`       | The landing page (`/`) and its translations               |
| `src/serviceWorker/` | Offline support                                           |
| `src/webmcp/`        | Editor tools for AI agents in the browser (WebMCP)        |
| `deploy/`, `public/` | Hosting: nginx, Docker, Kubernetes, Cloudflare headers    |

[docs/architecture.md](docs/architecture.md) explains the render pipeline and
why it's shaped that way.

### Contracts

Modules have a `__contract__.test.ts` that defines their interface from the
outside. Don't weaken one to make code pass. If a contract genuinely has to
change, rewrite the test to assert the new behaviour and say why in the commit.
The same goes for `src/core/` in general: changes there are fine, but the
commit message should say why.

Documents are immutable: undo and redo are a stack of `LabelDocument`
snapshots, so never change a document, element or nested value in place.

## Translations

The app is in English, German, French, Spanish (Latin American), Italian,
Dutch, Brazilian Portuguese, Japanese and Simplified Chinese. The translations
were made by AI, so native-speaker fixes are welcome.

- **Editor:** `src/i18n/locales/<language>.json`. English, the source, is in
  `src/i18n/en/*.ts`, where comments give translators context.
- **Landing page:** `src/landing/locales/<language>.json`. The English source
  is `index.html` (elements marked `data-i18n`).

Keep placeholders such as `{name}` and `{count, plural, ...}` and inline tags
as they are; a test fails if they don't match the English.

**Adding a string to the editor:** add it to the right `src/i18n/en/*.ts`
file, use it with `t("area.id")` (or `useT()` in components), and add it to
every locale file. The tests fail if any language is missing a key. A machine
translation is fine; say so in the pull request.

**Adding a language:** add it to `LOCALES` in `src/i18n/locales.ts`, then add
both locale files. Open an issue first so we can talk about it.

## Pull requests

- Keep each pull request to one change, with tests for behaviour you add or
  fix.
- Write commit messages as a plain sentence saying what changed
  ("Code 128 warns when bars drop below 3 dots"), with the why in the body
  when it isn't obvious.
- For UI changes, include a screenshot. The design keeps to ink and grey;
  the orange-red accent is only for the main action (Print).
- Check new controls with the keyboard and a screen reader name, and make
  sure text still fits in German, which runs longest.

By contributing you agree your work is released under the
[MIT license](LICENSE).
