/**
 * The Printer tab's serial-port section: connect a printer that appears as a
 * COM port, its line settings, and then the same language and calibration
 * settings a USB printer has. Hidden where the browser has no Web Serial.
 */

import { useState } from "react";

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
  const [error, setError] = useState<string | null>(null);
  if (!serial.supported) return null;
  const { port } = serial;

  return (
    <section className="printer-panel" id="serial-printer" aria-labelledby="serial-printer-title">
      <h2 id="serial-printer-title">Serial port</h2>
      {port ? (
        <p className="hint">
          Connected: <strong>{serial.name}</strong>. Print sends labels straight to it.
        </p>
      ) : (
        <p className="hint">
          For printers that show up as a serial (COM) port: USB serial, Bluetooth, or a
          vendor&rsquo;s virtual COM port. Works on Windows too, with no dialog.
        </p>
      )}
      <button type="button" onClick={() => void serial.connect()}>
        {port ? "Change port" : "Connect serial port…"}
      </button>
      {port && (
        <button
          type="button"
          onClick={async () => {
            const name = serial.name;
            await serial.disconnect();
            setError(null);
            notify({ message: `Disconnected ${name}. Print uses the system dialog again.` });
          }}
        >
          Disconnect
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
          <span>Baud rate</span>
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
          <span>Flow control</span>
          <select
            value={options.flowControl}
            onChange={(event) =>
              save({
                ...options,
                flowControl: event.target.value === "hardware" ? "hardware" : "none",
              })
            }
          >
            <option value="none">None</option>
            <option value="hardware">Hardware (RTS/CTS)</option>
          </select>
        </label>
      </div>
      <p className="hint">
        Match the printer&rsquo;s own serial settings; 9600 is the usual default. USB and Bluetooth
        ports ignore both.
      </p>
    </>
  );
}
