/**
 * What to do on Windows, where the browser cannot print to a USB printer
 * directly. Shown in the USB setup dialog on Windows, and in place of a raw
 * "Access denied" when a connect or a print runs into Windows' driver.
 *
 * The options, best first: the print dialog with the printer's own driver
 * (works today for every printer), a serial port (for printers that have
 * one), and for ZPL printers a Generic / Text Only queue. Never a driver swap
 * (Zadig / WinUSB): it makes direct USB work by stopping the printer working
 * everywhere else. docs/windows.md is the long version.
 */

import { TEXT_QUEUE_UNTESTED } from "./TextQueueSetup.tsx";

interface Props {
  /** The paper size to set in the driver, as the checklist words it. */
  paperSize: string;
  /** Windows refused a printer just now, rather than this being advice up front. */
  blocked?: boolean;
  /** Print this label through the system dialog. */
  onPrintDialog?: () => void;
  /** Pick a serial port; absent where the browser has no Web Serial. */
  onConnectSerial?: () => void;
  /** Open the text queue setup, for ZPL printers. */
  onTextQueue?: () => void;
}

export function WindowsPrintHelp({
  paperSize,
  blocked,
  onPrintDialog,
  onConnectSerial,
  onTextQueue,
}: Props) {
  return (
    <div className="windows-help">
      {blocked ? (
        <p>
          <strong>Windows is holding this printer.</strong> Its printer driver keeps USB printers to
          itself, so Chrome and Edge cannot open them directly (&ldquo;Access denied&rdquo;).
          Nothing is wrong with the printer. Print one of these ways instead:
        </p>
      ) : (
        <p>
          Windows&rsquo; printer driver keeps USB printers to itself, so the browser cannot print to
          them directly. These work instead:
        </p>
      )}
      <ol className="windows-help-options">
        <li>
          <h3>Print with the driver (recommended)</h3>
          <p>
            Install the printer&rsquo;s Windows driver, press <b>Print</b> and pick the printer. Set
            the paper size to <b>{paperSize}</b> in the driver (Settings &rsaquo; Printers &amp;
            scanners &rsaquo; your printer &rsaquo; Printing preferences), and keep the
            dialog&rsquo;s scale at 100%.
          </p>
          {onPrintDialog && (
            <button type="button" className="primary" onClick={onPrintDialog}>
              Print with the dialog
            </button>
          )}
        </li>
        {onConnectSerial && (
          <li>
            <h3>Serial port</h3>
            <p>
              If the printer shows up as a COM port (many receipt and Bluetooth printers do), print
              to it directly, with no dialog.
            </p>
            <button type="button" onClick={onConnectSerial}>
              Connect a serial port
            </button>
          </li>
        )}
        {onTextQueue && (
          <li>
            <h3>
              Zebra and other ZPL printers <span className="badge caution">Untested</span>
            </h3>
            <p>
              Send ZPL through a &ldquo;Generic / Text Only&rdquo; queue, which Windows already has.
              A two-minute setup, once. {TEXT_QUEUE_UNTESTED}
            </p>
            <button type="button" onClick={onTextQueue}>
              Set up a text queue
            </button>
          </li>
        )}
      </ol>
      <p className="hint">
        Don&rsquo;t replace the printer&rsquo;s driver with WinUSB (Zadig): the browser could then
        reach it, but Windows and every other program would stop printing to it.
      </p>
    </div>
  );
}
