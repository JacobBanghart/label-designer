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
import type { SerialPrinter } from "./useSerialPrinter.ts";
import type { UsbPrinter } from "./useUsbPrinter.ts";
import { WindowsPrintHelp } from "./WindowsPrintHelp.tsx";
import { isWindows } from "../transports/webusb/windows.ts";

type WindowsHelpProps = Parameters<typeof WindowsPrintHelp>[0];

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
  onClose: () => void;
  /** Opens the Printer tab, where darkness, direction and the test label are. */
  onOpenSettings: () => void;
  notify: (options: ToastOptions) => void;
  /** The Windows options card, shown in place of the setup steps on Windows. */
  windowsHelp: Omit<WindowsHelpProps, "blocked">;
  /** The serial-port printer, offered beside USB where the browser has Web Serial. */
  serial: SerialPrinter;
  /** Opens the Printer tab at the serial port's settings. */
  onOpenSerialSettings: () => void;
}

export function UsbSetupDialog({
  usb,
  onClose,
  onOpenSettings,
  notify,
  windowsHelp,
  serial,
  onOpenSerialSettings,
}: Props) {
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
          {device.manufacturerName ? ` (${device.manufacturerName})` : ""}. Print sends labels
          straight to it, with no dialog. For the system dialog, use the arrow beside Print.
        </p>
        <p className="hint">
          The printer&rsquo;s language (TSPL, ZPL or ESC/POS), darkness, direction and a test label
          are in the Printer tab.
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
      title={isWindowsOs() ? "Printing from Windows" : "Connect a USB label printer"}
      onClose={onClose}
      className="preview-modal-inner usb-setup"
    >
      <SetupSteps windowsHelp={windowsHelp} blocked={usb.blocked} />
      {usb.error && !usb.blocked && (
        <p className="error" role="alert">
          {usb.error}{" "}
          <a href={SETUP_GUIDE_URL} target="_blank" rel="noopener noreferrer">
            Troubleshooting
          </a>
        </p>
      )}
      <SerialOption
        serial={serial}
        onOpenSettings={() => {
          onClose();
          onOpenSerialSettings();
        }}
        onConnected={() => {
          onClose();
          notify({ message: "Serial port connected. Print now sends labels straight to it." });
          onOpenSerialSettings();
        }}
      />
      <div className="usb-setup-actions">
        <a href={SETUP_GUIDE_URL} target="_blank" rel="noopener noreferrer">
          Full setup guide
        </a>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        {/* On Windows, USB only works for the odd printer Windows lets go
            of, so it is offered, not pressed on. */}
        <button
          type="button"
          className={isWindowsOs() ? "" : "primary"}
          onClick={() => void connect()}
        >
          {isWindowsOs() ? "Try USB anyway" : "Connect printer"}
        </button>
      </div>
    </Modal>
  );
}

/** The OS to show steps for: Client Hints' answer on Windows, else the user agent's. */
function initialOs(): SetupOs {
  if (isWindows()) return "windows";
  return detectOs(typeof navigator === "undefined" ? "" : navigator.userAgent);
}

const isWindowsOs = () => initialOs() === "windows";

/**
 * A printer on a serial port, offered beside USB: the toolbar's USB button is
 * where people look for any direct connection. Hidden without Web Serial.
 */
function SerialOption({
  serial,
  onOpenSettings,
  onConnected,
}: {
  serial: SerialPrinter;
  onOpenSettings: () => void;
  onConnected: () => void;
}) {
  if (!serial.supported) return null;
  return (
    <div className="usb-setup-serial">
      <h3>Printer on a serial port?</h3>
      {serial.port ? (
        <p>
          Connected: <strong>{serial.name}</strong>. Print sends labels straight to it.{" "}
          <button type="button" className="link" onClick={onOpenSettings}>
            Serial settings
          </button>
        </p>
      ) : (
        <p>
          Some printers show up as a serial (COM) port instead: USB serial, Bluetooth, or a
          vendor&rsquo;s virtual COM port.{" "}
          <button
            type="button"
            className="link"
            onClick={async () => {
              if (await serial.connect()) onConnected();
            }}
          >
            Connect a serial port
          </button>
        </p>
      )}
      {serial.error && (
        <p className="error" role="alert">
          {serial.error}
        </p>
      )}
    </div>
  );
}

function SetupSteps({
  windowsHelp,
  blocked,
}: {
  windowsHelp: Omit<WindowsHelpProps, "blocked">;
  blocked: boolean;
}) {
  const [os, setOs] = useState<SetupOs>(initialOs);
  const [idText, setIdText] = useState("");
  const id = useId();
  const usbId = parseUsbId(idText) ?? parseUsbId(EXAMPLE_USB_ID)!;

  return (
    <>
      {os !== "windows" && (
        <p>
          Print straight to a thermal label printer, with no print dialog. Works with printers that
          speak TSPL: Rollo, TSC and most of their rebadges. Zebra (ZPL) and receipt printers
          (ESC/POS) are supported too, verified in software but not yet on a printer.
        </p>
      )}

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
        // The serial option has its own section below the steps.
        <WindowsPrintHelp {...windowsHelp} onConnectSerial={undefined} blocked={blocked} />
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
