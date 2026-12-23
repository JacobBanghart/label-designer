<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

---

# No BS Labels

Browser label editor for thermal printers (repo name: label-designer). Static
client-side bundle: no backend, no accounts. The only server
code is `/ingest` (src/worker, deploy/ingest.js) for the anonymous usage and
printer stats, which only the official build sends (docs/telemetry.md). Human docs:
README.md, CONTRIBUTING.md (setup, layout, translations, PR rules),
docs/architecture.md. Read CONTRIBUTING.md before changing code.

## Rules

- **Toolchain:** `vp check --fix`, `vp test --run`, `vp build`; all green
  before you're done. Never add ESLint, Prettier, a Vitest config or `tsc`.
- **Public repo:** no secrets, personal details, internal hostnames or IPs in
  code, comments or commit messages.
- **`src/core/` changes need a stated reason** in the commit message. Never
  weaken a `__contract__` test; if a contract really changes, rewrite it to
  assert the new behaviour and say so.
- **Documents are immutable.** Undo/redo is a stack of `LabelDocument`
  snapshots; never mutate one in place.
- **Device pixels at the document's DPI** (203 or 300) everywhere; inches and
  mm only at the UI boundary. Never resample output.
- **`MonoRaster` is the only render artifact** transports consume. No PDF,
  PNG or ZPL detail leaks into the editor. The rasterizer doesn't use Konva.
- **Every user-visible string goes through `src/i18n`**, with the key added to
  all locale JSON files (tests enforce parity). Landing page text lives in
  `index.html` (`data-i18n`) and `src/landing/locales/`.
- **Usage stats, printer stats and crash reports go through the allowlist** (src/site/telemetryEvents.ts),
  documented field by field in docs/telemetry.md (a test keeps them in step);
  never label content. Off unless the build sets `SITE_TELEMETRY=1`.
- **No third-party requests**, with two exceptions, each only when its button
  is pressed and only in a build that turns it on: PostHog's survey script
  (Feedback, `SITE_SURVEY`, src/site/feedback.ts), and Google Drive's or
  Dropbox's API (Sync, src/cloud, docs/cloud-sync.md; no script of theirs). Otherwise the CSP is `connect-src 'self'`; keep
  `public/_headers` and `deploy/nginx.conf` in step (`src/deployHeaders.test.ts`).
- **Design:** ink and grey; the vermilion `--print` colour is only for the
  primary action (Print, "Make a label").
- **Landing page copy:** plain and specific, each fact once. No slogans, no
  lists of negatives, no developer jargon.
- **Dependencies** need a deliberate decision; prefer a small in-house
  implementation in `src/core/`.
- The pre-commit hook leaves a "lint-staged automatic backup" stash entry;
  leave it alone.

## Verify UI changes

Build and preview (`vp build && vp preview`), then check the change in a real
browser at desktop and phone widths, in English and German (longest strings),
with the keyboard, and with no console errors.
