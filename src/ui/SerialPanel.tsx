/**
 * The Printer tab's serial-port section: connect a printer that appears as a
 * COM port, its line settings, and then the same language and calibration
 * settings a USB printer has. Hidden where the browser has no Web Serial.
 */

import { useState } from "react";

import { rich, useT } from "../i18n/react.ts";
import {
  BAUD_RATES,
  loadSerialOptions,
  portIdentity,
  saveSerialOptions,
  type SerialOptions,
  type SerialPortLike,
} from "../transports/webserial/index.ts";
import { profileKey } from "../transports/webusb/profile.ts";
import { DeviceSettings } from "./PrinterPanel.tsx";
import type { ToastOptions } from "./Toast.tsx";
import type { SerialPrinter } from "./useSerialPrinter.ts";

interface Props {
  serial: SerialPrinter;
  receiptStock: boolean;
  printableWidthMm: number;
  notify: (options: ToastOptions) => void;
  onTestPrint: () => Promise<string | null>;
}

export function SerialPanel({
  serial,
  receiptStock,
  printableWidthMm,
  notify,
  onTestPrint,
}: Props) {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  if (!serial.supported) return null;
  const { port } = serial;

  return (
    <section className="printer-panel" id="serial-printer" aria-labelledby="serial-printer-title">
      <h2 id="serial-printer-title">{t("print.serial.heading")}</h2>
      {port ? (
        <p className="hint">
          {rich(t("print.setup.serialConnected", { name: serial.name ?? "" }), {
            b: (text) => <strong>{text}</strong>,
          })}
        </p>
      ) : (
        <p className="hint">{t("print.serial.intro")}</p>
      )}
      <button type="button" onClick={() => void serial.connect()}>
        {port ? t("print.serial.change") : t("print.serial.connect")}
      </button>
      {port && (
        <button
          type="button"
          onClick={async () => {
            const name = serial.name;
            await serial.disconnect();
            setError(null);
            notify({ message: t("print.serial.disconnected", { name: name ?? "" }) });
          }}
        >
          {t("print.serial.disconnect")}
        </button>
      )}
      {(error ?? serial.error) && (
        <p className="error" role="alert">
          {error ?? serial.error}
        </p>
      )}
      {port && (
        <>
          <LineSettings key={profileKey(portIdentity(port))} port={port} />
          <DeviceSettings
            key={`settings-${profileKey(portIdentity(port))}`}
            device={portIdentity(port)}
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

/** Baud rate and flow control, saved per port. */
function LineSettings({ port }: { port: SerialPortLike }) {
  const t = useT();
  const [options, setOptions] = useState<SerialOptions>(() => loadSerialOptions(port));
  const save = (next: SerialOptions) => {
    setOptions(next);
    saveSerialOptions(port, next);
  };
  const rates: readonly number[] = BAUD_RATES.includes(options.baudRate as never)
    ? BAUD_RATES
    : [...BAUD_RATES, options.baudRate];
  return (
    <>
      <div className="field-row">
        <label className="field">
          <span>{t("print.serial.baud")}</span>
          <select
            value={options.baudRate}
            onChange={(event) => save({ ...options, baudRate: Number(event.target.value) })}
          >
            {rates.map((rate) => (
              <option key={rate} value={rate}>
                {rate}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t("print.serial.flow")}</span>
          <select
            value={options.flowControl}
            onChange={(event) =>
              save({
                ...options,
                flowControl: event.target.value === "hardware" ? "hardware" : "none",
              })
            }
          >
            <option value="none">{t("print.serial.flowNone")}</option>
            <option value="hardware">{t("print.serial.flowHardware")}</option>
          </select>
        </label>
      </div>
      <p className="hint">{t("print.serial.lineHint")}</p>
    </>
  );
}
