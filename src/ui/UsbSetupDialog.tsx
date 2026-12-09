/**
 * Connecting a USB label printer, from the toolbar's USB button beside Print.
 *
 * Connect printer used to sit three scrolls down the Printer tab, behind a
 * link to a setup guide on GitHub. Here the setup steps for this computer come
 * first and the Connect button is right under them, with the quick test ahead
 * of the permanent setup: most people want to know whether their printer
 * works at all before installing anything. docs/direct-usb.md has the long
 * version of the same steps.
 */

import { useId, useState, type ReactNode } from "react";

import { Modal } from "./Modal.tsx";
import type { ToastOptions } from "./Toast.tsx";
import {
  detectOs,
  EXAMPLE_USB_ID,
  LINUX_QUICK_TEST,
  linuxPermanentSetup,
  parseUsbId,
  type SetupOs,
} from "./usbSetup.ts";
import type { UsbPrinter } from "./useUsbPrinter.ts";

export const SETUP_GUIDE_URL =
  "https://github.com/JacobBanghart/label-designer/blob/main/docs/direct-usb.md";

const OS_LABELS: Record<SetupOs, string> = {
  linux: "Linux",
  mac: "macOS",
  windows: "Windows",
  chromeos: "ChromeOS",
};

interface Props {
  usb: UsbPrinter;
  /** Print goes to the printer rather than the dialog (the Printer tab's choice). */
  directUsb: boolean;
  onClose: () => void;
  /** Opens the Printer tab, where darkness, direction and the test label are. */
  onOpenSettings: () => void;
  notify: (options: ToastOptions) => void;
}

export function UsbSetupDialog({ usb, directUsb, onClose, onOpenSettings, notify }: Props) {
  const { device } = usb;
  const connect = async () => {
    if (await usb.connect()) {
      onClose();
      notify({ message: "Printer connected. Print now sends labels straight to it." });
    }
  };

  if (usb.notice) {
    return (
      <Modal title="USB printer" onClose={onClose} className="preview-modal-inner usb-setup">
        <p>{usb.notice}</p>
      </Modal>
    );
  }

  if (device) {
    const name = device.productName ?? "Printer";
    return (
      <Modal title="USB printer" onClose={onClose} className="preview-modal-inner usb-setup">
        <p>
          Connected: <strong>{name}</strong>
          {device.manufacturerName ? ` (${device.manufacturerName})` : ""}.{" "}
          {directUsb
            ? "Print sends labels straight to it, with no dialog."
            : "Print still uses the system dialog, as chosen in the Printer tab."}
        </p>
        <p className="hint">
          Darkness, direction, offsets and a test label are in the Printer tab.
        </p>
        {usb.error && (
          <p className="error" role="alert">
            {usb.error}
          </p>
        )}
        <div className="usb-setup-actions">
          <button
            type="button"
            onClick={async () => {
              const forgotten = await usb.forget();
              if (forgotten === null) return;
              onClose();
              notify({
                message: `Forgot ${forgotten}. Print uses the system dialog until you connect it again.`,
              });
            }}
          >
            Forget printer
          </button>
          <button type="button" onClick={() => void usb.connect()}>
            Change printer
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
          >
            Printer settings
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title="Connect a USB label printer"
      onClose={onClose}
      className="preview-modal-inner usb-setup"
    >
      <SetupSteps />
      {usb.error && (
        <p className="error" role="alert">
          {usb.error}{" "}
          <a href={SETUP_GUIDE_URL} target="_blank" rel="noopener noreferrer">
            Troubleshooting
          </a>
        </p>
      )}
      <div className="usb-setup-actions">
        <a href={SETUP_GUIDE_URL} target="_blank" rel="noopener noreferrer">
          Full setup guide
        </a>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="primary" onClick={() => void connect()}>
          Connect printer
        </button>
      </div>
    </Modal>
  );
}

function SetupSteps() {
  const [os, setOs] = useState<SetupOs>(() =>
    detectOs(typeof navigator === "undefined" ? "" : navigator.userAgent),
  );
  const [idText, setIdText] = useState("");
  const id = useId();
  const usbId = parseUsbId(idText) ?? parseUsbId(EXAMPLE_USB_ID)!;

  return (
    <>
      <p>
        Print straight to a thermal label printer, with no print dialog. Works with printers that
        speak TSPL: Rollo, TSC and most of their rebadges.
      </p>

      <div className="segmented usb-setup-os" role="group" aria-label="Your computer">
        {(Object.keys(OS_LABELS) as SetupOs[]).map((value) => (
          <button
            key={value}
            type="button"
            className={os === value ? "active" : ""}
            aria-pressed={os === value}
            onClick={() => setOs(value)}
          >
            {OS_LABELS[value]}
          </button>
        ))}
      </div>

      {os === "linux" && (
        <>
          <h3>Just testing?</h3>
          <p>
            Linux&rsquo;s printer driver holds the printer, so release it first. This lasts until
            you unplug the printer. Paste into a terminal, then press <b>Connect printer</b>:
          </p>
          <Command text={LINUX_QUICK_TEST} label="quick test command" />

          <details className="usb-setup-permanent">
            <summary>Set it up permanently</summary>
            <p>
              A udev rule releases the printer every time it is plugged in. Printing through the
              system dialog keeps working.
            </p>
            <label className="field" htmlFor={`${id}-usbid`}>
              <span>
                Printer id: run <code>lsusb</code> and copy the ID, like {EXAMPLE_USB_ID}
              </span>
            </label>
            <input
              id={`${id}-usbid`}
              type="text"
              placeholder={EXAMPLE_USB_ID}
              value={idText}
              spellCheck={false}
              onChange={(event) => setIdText(event.target.value)}
            />
            {idText.trim() !== "" && !parseUsbId(idText) && (
              <p className="error">That is not an id like {EXAMPLE_USB_ID}.</p>
            )}
            <Command text={linuxPermanentSetup(usbId)} label="permanent setup command" />
            <p className="hint">Then unplug the printer and plug it back in.</p>
          </details>
        </>
      )}

      {os === "mac" && (
        <p>
          There is usually nothing to set up: press <b>Connect printer</b> and pick the printer.
          (Not tested on a Mac yet; if it fails, Print with the system dialog still works.)
        </p>
      )}

      {os === "windows" && (
        <p>
          Windows keeps USB printers for its own driver, and the browser cannot reach them without
          replacing it, which breaks normal printing. Use <b>Print</b> with the system dialog
          instead: install the printer&rsquo;s driver and choose the label&rsquo;s paper size.
        </p>
      )}

      {os === "chromeos" && (
        <p>
          Not tested on ChromeOS yet. Press <b>Connect printer</b>; if the printer cannot be
          claimed, use Print with the system dialog.
        </p>
      )}
    </>
  );
}

/** A command to paste, with a Copy button. */
function Command({ text, label }: { text: string; label: string }): ReactNode {
  const [copied, setCopied] = useState(false);
  return (
    <div className="usb-setup-command">
      <pre>
        <code>{text}</code>
      </pre>
      <button
        type="button"
        aria-label={`Copy the ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            // Clipboard refused: the text is selectable all the same.
          }
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
