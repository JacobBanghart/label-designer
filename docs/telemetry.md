# Anonymous usage stats, printer stats and crash reports

The official site, [nobslabels.com](https://nobslabels.com), counts a few
anonymous facts about how it is used: which of its buttons get used, which
printers people connect, which printer language and label sizes they use, and
whether the print worked. That shows where people get stuck, which printers
to support next and where printing fails. When the editor hits an error, it
also sends a crash report: the kind of error and where in the site's own code
it happened, so the bug can be fixed. We keep this to an absolute minimum,
use it only to improve the app, and none of it is ever about what is on your
labels.

There is also a [feedback form](#the-feedback-form), which sends what you
type into it, and only when you press Send.

This page lists every event and every field that can be sent. The list is
enforced in code: [src/site/telemetryEvents.ts](../src/site/telemetryEvents.ts)
is the allowlist, the browser builds events only from it, and the server
checks every event against it again and drops anything else. A test keeps
this page and that file in step.

## What is never sent

- Anything on a label: text, barcode values, images, layer or label names.
- File names, the contents of imported files or spreadsheets, URLs: not the
  page's address, not the referrer (only whether the page before was on this
  site), and not a `#label=` link, which holds a whole label.
- Error messages, which can quote anything, a barcode value included: only a
  fixed [error code](#error-codes), or in a crash report the fixed text
  `message not sent`.
- In a crash report, anything from outside the site's own code: frames from
  browser extensions, other sites' scripts or code run with `eval`, and
  source lines or variables.
- Your IP address, cookies, or the full user agent string. Only the browser
  family and OS family are sent, worked out in your browser.
- Any id that recognises you later. Each browser tab picks a random id, so
  that one visit (landing page, editor, print) can be counted together. It is
  kept in the tab's `sessionStorage` and is gone when the tab closes; the next
  visit gets a new one.

## Turning it off

- In the editor's **Printer** tab, untick **Share anonymous usage stats
  and crash reports**. One switch turns off everything here. The first visit
  to the editor also shows a note with a **Turn off** button.
- If your browser sends [Global Privacy Control](https://globalprivacycontrol.org/),
  nothing is sent and the switch shows as off.
- A browser driven by a test tool (`navigator.webdriver`) sends nothing either.

The choice is stored in your browser (`localStorage`), like your labels.

## Self-hosted copies send nothing

Only the official site's build turns the stats and crash reports on
(`SITE_TELEMETRY=1`, set in its deploy). The Docker image, the staging site,
a local `vp dev` or `vp build`, and any copy you host yourself are built
without it: the code is left out of the bundle, there is no notice or
switch, the landing page says no analytics are collected, and no request is
made.

An operator can turn the stats on for their own copy, sending them to their
own PostHog project, never to ours: build with `SITE_TELEMETRY=1` and give
the server their own `POSTHOG_KEY` (and `POSTHOG_HOST` for PostHog's EU cloud
or their own PostHog). See [self-hosting](self-hosting.md#printer-stats).
Their landing page then says "this site counts...", not nobslabels.com.

## How it is sent

The browser POSTs each event, as JSON, to `/ingest` on the site it came from.
It is sent after the fact, without waiting, and a failure to send never
affects the app.

On nobslabels.com, `/ingest` is a small Cloudflare Worker
([src/worker/ingest.ts](../src/worker/ingest.ts)). It checks the event against
the allowlist, then forwards it to [PostHog](https://posthog.com) (US cloud)
with person profiles and GeoIP lookup turned off. It forwards only the event:
none of your request's headers, cookies or address. In the Docker image, nginx
does the same with [deploy/ingest.js](../deploy/ingest.js), and only when its
operator has set a key.

## The feedback form

The **Feedback** button opens a one-question survey by
[PostHog](https://posthog.com), who also store the stats. The form is their
code, so this is how it is kept small
([src/site/feedback.ts](../src/site/feedback.ts)):

- Their script is loaded from `us-assets.i.posthog.com` only when you press
  Feedback. Until then the site contacts no one but its own server. PostHog's
  servers then see your IP address, as any site you load a file from does;
  the project is set to discard it.
- Page views, click tracking, session recording, feature flags and cookies
  are all turned off in it.
- It sends one event, when you press Send: `survey sent`, with your answer,
  the survey's and question's ids, and the visit's random id (so an answer can
  be read beside the clicks counted in the same visit, if stats are on). The
  page's address, your browser and your screen size are removed first.
- It keeps two notes in your browser (`localStorage`), so it knows the survey
  was seen: `seenSurvey_<id>` and `lastSeenSurveyDate`.

The editor asks for feedback once, after your first print or export. The
content security policy of this build allows PostHog's two addresses and
nothing else. A build without `SITE_SURVEY` has no form: Feedback opens the
project's GitHub issues, and the policy allows only the site's own server.

## Events

### `page_view`

The landing page or the editor was opened.

| Field         | Values                                                       | What it is                                                     |
| ------------- | ------------------------------------------------------------ | -------------------------------------------------------------- |
| `page`        | `landing`, `editor`                                          | Which page                                                     |
| `came_from`   | `this_site`, `elsewhere`                                     | Whether the page before it was on this site; never its address |
| `returning`   | `true`, `false`                                              | Whether this browser already has a saved label                 |
| `ui_language` | `en`, `de`, `fr`, `es`, `it`, `nl`, `pt-BR`, `ja`, `zh-Hans` | The language the page is shown in                              |

### `action`

One of these controls was used.

| Field  | Values                                                                                                                                                                                                                                                      | What it is                                                                    |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `name` | `open_editor`, `open_file`, `view_source`, `template_picked`, `element_added`, `import`, `export`, `print_clicked`, `printer_picker_opened`, `printer_picker_cancelled`, `usb_help_opened`, `sync_google`, `sync_dropbox`, `save_folder`, `feedback_opened` | Which one                                                                     |
| `kind` | `text`, `image`, `barcode`, `shape`, `label`, `pdf`, `png`, `zpl`, `json`, `data`, `other`                                                                                                                                                                  | What kind of thing was added, imported or exported; never its content or name |

### `printer_connected`

A USB printer or serial port was picked in the browser's chooser.

| Field             | Values                  | What it is                                                                     |
| ----------------- | ----------------------- | ------------------------------------------------------------------------------ |
| `transport`       | `usb`, `serial`         | How the printer is connected                                                   |
| `vendor_id`       | 0 to 65535              | The USB vendor id (for a serial port, its USB adapter's), if there is one      |
| `product_id`      | 0 to 65535              | The USB product id (for a serial port, its USB adapter's), if there is one     |
| `language`        | `tspl`, `zpl`, `escpos` | The printer language it will be sent                                           |
| `language_source` | `suggested`, `chosen`   | Whether that language is the app's suggestion or was picked in the Printer tab |

### `test_print`

The Printer tab's **Test print**, which prints a calibration label.

| Field             | Values                                   | What it is                                                  |
| ----------------- | ---------------------------------------- | ----------------------------------------------------------- |
| `transport`       | `usb`, `serial`, `textqueue`             | The route: USB, serial port, or the Windows text-only queue |
| `vendor_id`       | 0 to 65535                               | As in `printer_connected`                                   |
| `product_id`      | 0 to 65535                               | As in `printer_connected`                                   |
| `language`        | `tspl`, `zpl`, `escpos`                  | The printer language sent                                   |
| `language_source` | `suggested`, `chosen`                    | As in `printer_connected`                                   |
| `dpi`             | 100 to 600                               | The label's resolution (203 or 300)                         |
| `width_mm`        | 1 to 400                                 | The label's width, rounded to a whole millimetre            |
| `height_mm`       | 1 to 400                                 | The label's height, rounded to a whole millimetre           |
| `stock`           | a [stock preset id](#stock), or `custom` | The label stock picked                                      |
| `result`          | `ok`, `error`                            | Whether it was sent to the printer                          |
| `error_code`      | an [error code](#error-codes)            | Why it failed, when it did                                  |

### `print_result`

A print from the **Print** button, whichever way it went.

| Field             | Values                                   | What it is                                                       |
| ----------------- | ---------------------------------------- | ---------------------------------------------------------------- |
| `transport`       | `usb`, `serial`, `dialog`, `textqueue`   | The route; `dialog` is the browser's print dialog                |
| `vendor_id`       | 0 to 65535                               | As in `printer_connected` (not sent for `dialog` or `textqueue`) |
| `product_id`      | 0 to 65535                               | As in `printer_connected` (not sent for `dialog` or `textqueue`) |
| `language`        | `tspl`, `zpl`, `escpos`                  | The printer language sent (not sent for `dialog`)                |
| `language_source` | `suggested`, `chosen`                    | As in `printer_connected` (not sent for `dialog` or `textqueue`) |
| `dpi`             | 100 to 600                               | The label's resolution                                           |
| `width_mm`        | 1 to 400                                 | The label's width, rounded to a whole millimetre                 |
| `height_mm`       | 1 to 400                                 | The label's height, rounded to a whole millimetre                |
| `stock`           | a [stock preset id](#stock), or `custom` | The label stock picked                                           |
| `copies`          | `1`, `2-5`, `6-20`, `21+`                | Copies of each label, in a range                                 |
| `records`         | `1`, `2-10`, `11-100`, `101+`            | Different labels in the print (a spreadsheet run), in a range    |
| `result`          | `ok`, `error`                            | Whether it was sent to the printer or dialog                     |
| `error_code`      | an [error code](#error-codes)            | Why it failed, when it did                                       |

### `$exception`

A crash report: the editor hit an error it didn't expect. It is PostHog
error tracking's own event, so PostHog can group the same error together and
show where it happened. A report is sent only for an error whose stack runs
through the site's own code (an extension's error is not ours to fix), at
most 5 per page load, and the same error once. An error that stops a print
also counts that print as failed, with the error code `crashed` (or
`render_failed`).

| Field             | Values                                 | What it is                                              |
| ----------------- | -------------------------------------- | ------------------------------------------------------- |
| `$exception_list` | exactly one exception, as below        | The error                                               |
| `during_print`    | `true`, `false`                        | Whether a print was in progress                         |
| `transport`       | `usb`, `serial`, `dialog`, `textqueue` | The print's route, when a print was in progress         |
| `language`        | `tspl`, `zpl`, `escpos`                | The printer language sent, when a print was in progress |

The exception:

| Field                 | Values                                               | What it is                                                                                     |
| --------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `type`                | a name ending in `Error` or `Exception`              | The kind of error, such as `TypeError` or `NotAllowedError`; any other name is sent as `Error` |
| `value`               | `message not sent`, or an [error code](#error-codes) | Never the message. The print's own reports carry the code the print got                        |
| `mechanism.type`      | `onerror`, `onunhandledrejection`, `print`           | How it was caught: an uncaught error, a promise nobody handled, or the print path              |
| `mechanism.handled`   | `true`, `false`                                      | `true` only when the print path caught it                                                      |
| `mechanism.synthetic` | `false`                                              | Always `false`                                                                                 |
| `stacktrace.type`     | `raw`                                                | Always `raw`: PostHog reads the frames against the site's source maps                          |

Each of the stack's frames, at most 30, innermost last:

| Field      | Values                                           | What it is                                                                        |
| ---------- | ------------------------------------------------ | --------------------------------------------------------------------------------- |
| `platform` | `web:javascript`                                 | Always the same                                                                   |
| `filename` | `/assets/<name>.js`                              | The site's own bundle file, as a path on this site: no address, query or `#` part |
| `function` | a function name, up to 64 letters/digits, or `?` | The function's name in the bundle, or `?` when it has none                        |
| `lineno`   | 1 to 100000000                                   | The line in the bundle file                                                       |
| `colno`    | 0 to 100000000                                   | The column in the bundle file                                                     |
| `in_app`   | `true`                                           | Always `true`: other frames are left out                                          |
| `chunk_id` | a UUID                                           | Which uploaded source map the file belongs to (see [Source maps](#source-maps))   |

### Sent with every event

| Field         | Values                                                             | What it is                                              |
| ------------- | ------------------------------------------------------------------ | ------------------------------------------------------- |
| `app_version` | the build id, e.g. `abc1234-mxmxa31m`                              | The commit the site was built from, and when            |
| `browser`     | `chrome`, `edge`, `firefox`, `safari`, `opera`, `samsung`, `other` | The browser family, worked out in your browser          |
| `os`          | `windows`, `macos`, `linux`, `chromeos`, `android`, `ios`, `other` | The operating system family, worked out in your browser |

Besides the fields, each event carries its name and the page load's random
id (16 hex digits). PostHog stores the time it arrived.

## Source maps

The site's code is minified, so a crash report's frames point into a
squeezed file. To read them, the official site's build also writes source
maps, and CI uploads them to PostHog error tracking with
[`posthog-cli`](https://posthog.com/docs/error-tracking/upload-source-maps/cli)
(`sourcemap inject`, then `sourcemap upload`). `inject` adds a one-line
snippet and a `//# chunkId=` comment to each bundle file, so a report's
frames can name the map they belong to (`chunk_id`).

The maps are never served: the bundle has no `sourceMappingURL` comment,
CI deletes the maps before deploying (`scripts/remove-sourcemaps.sh`, which
fails the deploy if one is left), the service worker never caches them, and
the Docker image deletes them too.

The upload uses the `POSTHOG_SOURCEMAP_KEY` secret, a PostHog personal API
key that can only write error tracking data. Without it, CI skips the upload
and reports show minified stacks. To check it worked:

1. The deploy run's **Upload source maps to PostHog** step logs the chunks
   it injected and uploaded, and **Remove source maps** passes.
2. The live bundle carries the ids: `curl -s https://nobslabels.com/app`
   names the `/assets/app-*.js` file, whose last line is
   `//# chunkId=<uuid>`, and `curl -sI` for that file plus `.map` is a 404.
3. PostHog has that chunk's map:
   `POSTHOG_CLI_API_KEY=... POSTHOG_CLI_PROJECT_ID=815915 bunx @posthog/cli@0.20.2 symbol-sets download --ref <uuid>`
   downloads it.
4. A crash report from the live site (in the editor's devtools console,
   `setTimeout(() => { throw new TypeError("test") })`) shows up in
   PostHog's error tracking with its stack in `src/` files and lines.

## Error codes

`error_code` is one of these, from
[src/core/printErrors.ts](../src/core/printErrors.ts):

| Code                | Meaning                                                      |
| ------------------- | ------------------------------------------------------------ |
| `access_denied`     | The operating system holds the printer (a driver claimed it) |
| `no_printer`        | No printer or port is connected                              |
| `no_endpoint`       | The USB device has nowhere to send print data                |
| `transfer_failed`   | A USB transfer did not complete                              |
| `device_error`      | Any other error from the USB device                          |
| `port_in_use`       | The serial port is open in another program                   |
| `port_open_failed`  | The serial port would not open                               |
| `port_not_writable` | The serial port opened but can't be written to               |
| `write_failed`      | Writing to the serial port stopped partway                   |
| `nothing_to_print`  | There were no labels to print                                |
| `dialog_failed`     | The print dialog failed                                      |
| `render_failed`     | Drawing the label failed before anything was sent            |
| `no_transport`      | That way of printing isn't available in this browser         |
| `crashed`           | The app hit an error of its own during the print (a bug)     |
| `unknown`           | Anything else                                                |

## Stock

`stock` is the id of one of the app's stock presets, such as `4x6`, `2x1`,
`receipt80`, `dymo-30252`, `brother-dk1201` or `avery-5160` (the full list is
`STOCK_IDS` in [src/site/telemetryEvents.ts](../src/site/telemetryEvents.ts)),
or `custom` for a size you measured yourself.
