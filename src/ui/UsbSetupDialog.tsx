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

import { rich, useT } from "../i18n/react.ts";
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
  const t = useT();
  const { device } = usb;
  const connect = async () => {
    if (await usb.connect()) {
      onClose();
      notify({ message: t("print.setup.connectedToast") });
    }
  };

  if (usb.notice) {
    return (
      <Modal
        title={t("print.setup.usbPrinter")}
        onClose={onClose}
        className="preview-modal-inner usb-setup"
      >
        <p>{usb.notice}</p>
      </Modal>
    );
  }

  if (device) {
    const name = device.productName ?? t("print.setup.printer");
    return (
      <Modal
        title={t("print.setup.usbPrinter")}
        onClose={onClose}
        className="preview-modal-inner usb-setup"
      >
        <p>
          {rich(
            device.manufacturerName
              ? t("print.setup.connectedMaker", { name, maker: device.manufacturerName })
              : t("print.setup.connected", { name }),
            { b: (text) => <strong>{text}</strong> },
          )}
        </p>
        <p className="hint">{t("print.setup.settingsHint")}</p>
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
                message: t("print.usb.forgot", { name: forgotten }),
              });
            }}
          >
            {t("print.usb.forget")}
          </button>
          <button type="button" onClick={() => void usb.connect()}>
            {t("print.usb.change")}
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
          >
            {t("print.setup.settings")}
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={isWindowsOs() ? t("print.setup.windowsTitle") : t("print.setup.title")}
      onClose={onClose}
      className="preview-modal-inner usb-setup"
    >
      <SetupSteps windowsHelp={windowsHelp} blocked={usb.blocked} />
      {usb.error && !usb.blocked && (
        <p className="error" role="alert">
          {usb.error}{" "}
          <a href={SETUP_GUIDE_URL} target="_blank" rel="noopener noreferrer">
            {t("print.setup.troubleshooting")}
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
          notify({ message: t("print.setup.serialConnectedToast") });
          onOpenSerialSettings();
        }}
      />
      <div className="usb-setup-actions">
        <a href={SETUP_GUIDE_URL} target="_blank" rel="noopener noreferrer">
          {t("print.setup.guide")}
        </a>
        <button type="button" onClick={onClose}>
          {t("print.flow.cancel")}
        </button>
        {/* On Windows, USB only works for the odd printer Windows lets go
            of, so it is offered, not pressed on. */}
        <button
          type="button"
          className={isWindowsOs() ? "" : "primary"}
          onClick={() => void connect()}
        >
          {isWindowsOs() ? t("print.setup.tryUsb") : t("print.setup.connect")}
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
  const t = useT();
  if (!serial.supported) return null;
  return (
    <div className="usb-setup-serial">
      <h3>{t("print.setup.serialHeading")}</h3>
      {serial.port ? (
        <p>
          {rich(t("print.setup.serialConnected", { name: serial.name ?? "" }), {
            b: (text) => <strong>{text}</strong>,
          })}{" "}
          <button type="button" className="link" onClick={onOpenSettings}>
            {t("print.setup.serialSettings")}
          </button>
        </p>
      ) : (
        <p>
          {t("print.setup.serialIntro")}{" "}
          <button
            type="button"
            className="link"
            onClick={async () => {
              if (await serial.connect()) onConnected();
            }}
          >
            {t("print.setup.serialConnect")}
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
  const t = useT();
  const [os, setOs] = useState<SetupOs>(initialOs);
  const [idText, setIdText] = useState("");
  const id = useId();
  const usbId = parseUsbId(idText) ?? parseUsbId(EXAMPLE_USB_ID)!;

  return (
    <>
      {os !== "windows" && <p>{t("print.setup.intro")}</p>}

      <div
        className="segmented usb-setup-os"
        role="group"
        aria-label={t("print.setup.yourComputer")}
      >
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
          <h3>{t("print.setup.justTesting")}</h3>
          <p>{rich(t("print.setup.linuxQuick"), { b: (text) => <b>{text}</b> })}</p>
          <Command text={LINUX_QUICK_TEST} copyLabel={t("print.setup.copyQuick")} />

          <details className="usb-setup-permanent">
            <summary>{t("print.setup.permanent")}</summary>
            <p>{t("print.setup.permanentIntro")}</p>
            <label className="field" htmlFor={`${id}-usbid`}>
              <span>
                {rich(t("print.setup.usbIdLabel", { example: EXAMPLE_USB_ID }), {
                  code: (text) => <code>{text}</code>,
                })}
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
              <p className="error">{t("print.setup.badId", { example: EXAMPLE_USB_ID })}</p>
            )}
            <Command text={linuxPermanentSetup(usbId)} copyLabel={t("print.setup.copyPermanent")} />
            <p className="hint">{t("print.setup.replug")}</p>
          </details>
        </>
      )}

      {os === "mac" && <p>{rich(t("print.setup.mac"), { b: (text) => <b>{text}</b> })}</p>}

      {os === "windows" && (
        // The serial option has its own section below the steps.
        <WindowsPrintHelp {...windowsHelp} onConnectSerial={undefined} blocked={blocked} />
      )}

      {os === "chromeos" && (
        <p>{rich(t("print.setup.chromeos"), { b: (text) => <b>{text}</b> })}</p>
      )}
    </>
  );
}

/** A command to paste, with a Copy button. */
function Command({ text, copyLabel }: { text: string; copyLabel: string }): ReactNode {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="usb-setup-command">
      <pre>
        <code>{text}</code>
      </pre>
      <button
        type="button"
        aria-label={copyLabel}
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
        {copied ? t("print.setup.copied") : t("print.setup.copy")}
      </button>
      {/* The button keeps its name; this says it worked. */}
      <span className="visually-hidden" role="status">
        {copied ? t("print.setup.copied") : ""}
      </span>
    </div>
  );
}
