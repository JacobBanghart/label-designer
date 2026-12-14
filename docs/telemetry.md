# Anonymous printer stats

The official site, [nobslabels.com](https://nobslabels.com), counts a few
anonymous facts about printing: which printers people connect, which printer
language and label sizes they use, and whether the print worked. That shows
which printers to support next and where printing fails. It is never about
what is on your labels.

This page lists every event and every field that can be sent. The list is
enforced in code: [src/site/telemetryEvents.ts](../src/site/telemetryEvents.ts)
is the allowlist, the browser builds events only from it, and the server
checks every event against it again and drops anything else. A test keeps
this page and that file in step.

## What is never sent

- Anything on a label: text, barcode values, images, layer or label names.
- File names, the contents of imported files or spreadsheets, URLs.
- Error messages (only a fixed [error code](#error-codes)).
- Your IP address, cookies, or the full user agent string. Only the browser
  family and OS family are sent, worked out in your browser.
- Any id that recognises you later. Each page load picks a random id so that
  a connect and the prints after it can be counted together; a reload starts
  a new one, and it is never stored.

## Turning it off

- In the editor's **Printer** tab, untick **Share anonymous printer stats**.
  The first visit also shows a note with a **Turn off** button.
- If your browser sends [Global Privacy Control](https://globalprivacycontrol.org/),
  nothing is sent and the switch shows as off.

The choice is stored in your browser (`localStorage`), like your labels.

## Self-hosted copies send nothing

Only the official site's build turns the stats on (`SITE_TELEMETRY=1`, set in
its deploy). The Docker image, the staging site, a local `vp dev` or
`vp build`, and any copy you host yourself are built without it: the code is
left out of the bundle, there is no notice or switch, the landing page says
no analytics are collected, and no request is made.

An operator can turn the stats on for their own copy, sending them to their
own PostHog project, never to ours: build with `SITE_TELEMETRY=1` and give
the server their own `POSTHOG_KEY` (and `POSTHOG_HOST` for PostHog's EU cloud
or their own PostHog). See [self-hosting](self-hosting.md#printer-stats).
Their landing page then says "this site counts...", not nobslabels.com.

## How it is sent

The browser POSTs each event, as JSON, to `/ingest` on the site it came from.
It is sent after the print, without waiting, and a failure to send never
affects printing. The content security policy still allows only the site's
own origin.

On nobslabels.com, `/ingest` is a small Cloudflare Worker
([src/worker/ingest.ts](../src/worker/ingest.ts)). It checks the event against
the allowlist, then forwards it to [PostHog](https://posthog.com) (US cloud)
with person profiles and GeoIP lookup turned off. It forwards only the event:
none of your request's headers, cookies or address. In the Docker image, nginx
does the same with [deploy/ingest.js](../deploy/ingest.js), and only when its
operator has set a key.

## Events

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

### Sent with every event

| Field         | Values                                                             | What it is                                              |
| ------------- | ------------------------------------------------------------------ | ------------------------------------------------------- |
| `app_version` | the build id, e.g. `abc1234-mxmxa31m`                              | The commit the site was built from, and when            |
| `browser`     | `chrome`, `edge`, `firefox`, `safari`, `opera`, `samsung`, `other` | The browser family, worked out in your browser          |
| `os`          | `windows`, `macos`, `linux`, `chromeos`, `android`, `ios`, `other` | The operating system family, worked out in your browser |

Besides the fields, each event carries its name and the page load's random
id (16 hex digits). PostHog stores the time it arrived.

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
| `unknown`           | Anything else                                                |

## Stock

`stock` is the id of one of the app's stock presets, such as `4x6`, `2x1`,
`receipt80`, `dymo-30252`, `brother-dk1201` or `avery-5160` (the full list is
`STOCK_IDS` in [src/site/telemetryEvents.ts](../src/site/telemetryEvents.ts)),
or `custom` for a size you measured yourself.
