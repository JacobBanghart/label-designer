/**
 * Why a print failed, as a fixed code rather than words.
 *
 * A PrintResult's message is for the person at the printer: it is translated,
 * and some messages quote the browser's own error text. The code is for
 * counting failures (the anonymous printer stats, src/site/telemetryEvents.ts),
 * so it is one of a fixed list and never carries free text.
 *
 * No imports: the stats Worker (src/worker) shares this list.
 */
export const PRINT_ERROR_CODES = [
  // The operating system holds the device (a driver claimed the USB printer).
  "access_denied",
  // No printer or port is connected or granted.
  "no_printer",
  // The USB device has no bulk-out endpoint to send to.
  "no_endpoint",
  // A USB transfer came back with a status other than "ok".
  "transfer_failed",
  // Any other error from the USB device.
  "device_error",
  // The serial port is open in another program.
  "port_in_use",
  // The serial port would not open for another reason.
  "port_open_failed",
  // The serial port opened but cannot be written to.
  "port_not_writable",
  // Writing to the serial port stopped partway.
  "write_failed",
  // There were no labels to print.
  "nothing_to_print",
  // The print dialog (or its hidden frame) failed.
  "dialog_failed",
  // Drawing the label to dots failed before anything was sent.
  "render_failed",
  // The print route is not available in this build or browser.
  "no_transport",
  // The app itself threw an error partway through the print: a bug of ours,
  // not the printer's. The crash report (src/site/crashReports.ts) has the stack.
  "crashed",
  // Anything else.
  "unknown",
] as const;

export type PrintErrorCode = (typeof PRINT_ERROR_CODES)[number];
