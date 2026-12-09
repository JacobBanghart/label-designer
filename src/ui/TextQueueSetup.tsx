/**
 * ZPL through a Windows "Generic / Text Only" queue: the setup card and the
 * Printer tab section that turns it on. See transports/textqueue for how it
 * works and docs/windows.md for the risks. Not tested on a printer yet, and
 * it says so wherever it is offered.
 */

import { useState } from "react";

import {
  isTextQueueEnabled,
  setTextQueueEnabled,
  TEXT_QUEUE_PRINTER,
} from "../transports/textqueue/index.ts";
import { DeviceSettings } from "./PrinterPanel.tsx";
import type { ToastOptions } from "./Toast.tsx";

export const TEXT_QUEUE_UNTESTED = "Not yet tested on a printer.";

/** The example queue name used throughout. */
export const TEXT_QUEUE_NAME = "Zebra RAW";

/** The one-time Windows setup, in the order Windows asks. */
export function TextQueueSteps() {
  return (
    <ol className="text-queue-steps">
      <li>
        <b>Add a printer by hand.</b> Settings &rsaquo; Bluetooth &amp; devices &rsaquo; Printers
        &amp; scanners &rsaquo; Add device &rsaquo; <i>Add manually</i>, then{" "}
        <i>Add a local printer or network printer with manual settings</i>.
      </li>
      <li>
        <b>Use the printer&rsquo;s existing USB port.</b> Choose <i>Use an existing port</i> and
        pick the one your Zebra&rsquo;s normal queue uses, like <code>USB001</code> (it is listed
        under that printer&rsquo;s Printer properties &rsaquo; Ports).
      </li>
      <li>
        <b>Pick the Generic / Text Only driver.</b> Manufacturer <i>Generic</i>, printer{" "}
        <i>Generic / Text Only</i>. If asked, use the driver that is already installed.
      </li>
      <li>
        <b>Name it</b> something like <i>{TEXT_QUEUE_NAME}</i>. Don&rsquo;t share it or make it the
        default. Your normal Zebra queue keeps working beside it.
      </li>
    </ol>
  );
}

interface PanelProps {
  receiptStock: boolean;
  printableWidthMm: number;
  notify: (options: ToastOptions) => void;
  /** Prints the calibration label through the text queue. */
  onTestPrint: () => Promise<string | null>;
  /** Told when the route turns on or off, so Print follows it. */
  onChange: (on: boolean) => void;
}

/** The Printer tab's text queue section: what it is, the setup, the switch, ZPL settings. */
export function TextQueuePanel({
  receiptStock,
  printableWidthMm,
  notify,
  onTestPrint,
  onChange,
}: PanelProps) {
  const [on, setOn] = useState(isTextQueueEnabled);
  const [error, setError] = useState<string | null>(null);

  return (
    <section
      className="printer-panel text-queue"
      id="text-queue"
      aria-labelledby="text-queue-title"
    >
      <h2 id="text-queue-title">
        Zebra on Windows: text queue <span className="badge caution">Untested</span>
      </h2>
      <p className="hint">
        For ZPL printers. Print sends the label as ZPL text through a &ldquo;Generic / Text
        Only&rdquo; print queue, which passes it to the printer unchanged. {TEXT_QUEUE_UNTESTED}{" "}
        Labelary, a ZPL renderer, draws the output exactly as previewed.
      </p>
      <details className="text-queue-setup" open={!on}>
        <summary>Set up the queue (once, about two minutes)</summary>
        <TextQueueSteps />
      </details>
      <label className="check">
        <input
          type="checkbox"
          checked={on}
          onChange={(event) => {
            const next = event.target.checked;
            setTextQueueEnabled(next);
            setOn(next);
            onChange(next);
          }}
        />
        Print ZPL through the text queue
      </label>
      {on && (
        <>
          <p className="hint">
            Print opens the dialog with the label as ZPL text: pick <b>{TEXT_QUEUE_NAME}</b> (your
            Generic / Text Only queue). Any other printer prints pages of code. For an ordinary
            print, use the arrow beside Print.
          </p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <DeviceSettings
            device={TEXT_QUEUE_PRINTER}
            only="zpl"
            receiptStock={receiptStock}
            printableWidthMm={printableWidthMm}
            notify={notify}
            onTestPrint={async () => setError(await onTestPrint())}
          />
        </>
      )}
    </section>
  );
}
