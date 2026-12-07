/**
 * Direct USB printer connection and its settings.
 *
 * These settings describe the hardware, not the label, so they live per browser
 * rather than in a document -- and they are exactly the knobs that were
 * previously locked inside a driver: rotation, darkness, media gap, and
 * registration offset.
 */

import { useEffect, useState } from "react";

import { DEFAULT_TSPL_SETTINGS, type TsplSettings } from "../core/tspl.ts";
import {
  forgetDevice,
  getGrantedDevice,
  loadTsplSettings,
  requestDevice,
  saveTsplSettings,
} from "../transports/webusb/index.ts";
import { directUsbNotice, isPhone } from "./directUsbNotice.ts";
import type { ToastOptions } from "./Toast.tsx";

const SETUP_GUIDE_URL =
  "https://github.com/JacobBanghart/label-designer/blob/main/docs/direct-usb.md";

interface Props {
  onConnectedChange: (connected: boolean) => void;
  /** Print through the system dialog even though a USB printer is paired. */
  preferDialog: boolean;
  onPreferDialogChange: (preferDialog: boolean) => void;
  /** Shows a notice, with an Undo where the change can be taken back. */
  notify: (options: ToastOptions) => void;
  /** Prints a calibration label with the settings as they currently stand. */
  onTestPrint: () => Promise<string | null>;
}

export function PrinterPanel({
  onConnectedChange,
  preferDialog,
  onPreferDialogChange,
  notify,
  onTestPrint,
}: Props) {
  const [testing, setTesting] = useState(false);
  const [device, setDevice] = useState<USBDevice | null>(null);
  const [settings, setSettings] = useState<TsplSettings>(() => loadTsplSettings());
  const [error, setErrorText] = useState<string | null>(null);
  // Whether the error is one the setup guide helps with (a failed connect).
  const [errorGuide, setErrorGuide] = useState(false);
  const setError = (text: string | null) => {
    setErrorText(text);
    setErrorGuide(false);
  };

  useEffect(() => {
    void getGrantedDevice().then((found) => {
      setDevice(found);
      onConnectedChange(found !== null);
    });
  }, [onConnectedChange]);

  const update = (patch: Partial<TsplSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveTsplSettings(next);
  };

  const notice = directUsbNotice(
    typeof navigator === "undefined" ? undefined : navigator,
    isPhone(),
  );
  if (notice) {
    return (
      <div className="printer-panel">
        <h2>Direct USB</h2>
        <p className="hint">{notice}</p>
      </div>
    );
  }

  return (
    <div className="printer-panel">
      <h2>Direct USB</h2>

      {device ? (
        <p className="hint">
          Connected: <strong>{device.productName ?? "printer"}</strong>
          {device.manufacturerName ? ` (${device.manufacturerName})` : ""}
        </p>
      ) : (
        <p className="hint">
          Print without the system dialog. Needs the printer detached from the OS driver first
          &mdash; see the{" "}
          <a href={SETUP_GUIDE_URL} target="_blank" rel="noopener noreferrer">
            direct USB setup guide
          </a>
          .
        </p>
      )}

      <button
        type="button"
        onClick={async () => {
          setError(null);
          try {
            const picked = await requestDevice();
            if (picked) {
              setDevice(picked);
              onConnectedChange(true);
            }
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
            setErrorGuide(true);
          }
        }}
      >
        {device ? "Change printer" : "Connect printer"}
      </button>
      {device && typeof device.forget === "function" && (
        <button
          type="button"
          onClick={async () => {
            const name = device.productName ?? "the printer";
            if (!(await forgetDevice(device))) {
              setError(`Could not forget ${name}.`);
              return;
            }
            setError(null);
            setDevice(null);
            onConnectedChange(false);
            notify({
              message: `Forgot ${name}. Print uses the system dialog until you connect it again.`,
            });
          }}
        >
          Forget printer
        </button>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
          {errorGuide && (
            <>
              {" "}
              <a href={SETUP_GUIDE_URL} target="_blank" rel="noopener noreferrer">
                Setup guide
              </a>
            </>
          )}
        </p>
      )}

      {device && (
        <>
          {/* Paired is not the same as wanted: a second printer, or a
              colleague's machine, can still go through the dialog. */}
          <fieldset className="print-route">
            <legend>When you press Print</legend>
            <label className="check">
              <input
                type="radio"
                name="print-route"
                checked={!preferDialog}
                onChange={() => onPreferDialogChange(false)}
              />
              Print via USB, no dialog
            </label>
            <label className="check">
              <input
                type="radio"
                name="print-route"
                checked={preferDialog}
                onChange={() => onPreferDialogChange(true)}
              />
              Use the system print dialog
            </label>
          </fieldset>

          <div className="field">
            <span>Direction</span>
            <div className="segmented">
              {([0, 1] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={settings.direction === value}
                  className={settings.direction === value ? "active" : ""}
                  onClick={() => update({ direction: value })}
                >
                  {value === 0 ? "Normal" : "Flipped"}
                </button>
              ))}
            </div>
            {/* This is the setting that was unreachable through the print
                dialog and made 2x1 stock print upside down. */}
            <p className="hint">Use Flipped if labels come out upside down.</p>
          </div>

          <div className="field-row">
            <label className="field">
              <span>Darkness (0&ndash;15)</span>
              <input
                type="number"
                min={0}
                max={15}
                value={settings.density}
                onChange={(event) => update({ density: Number(event.target.value) })}
              />
            </label>
            <label className="field">
              <span>Speed (1&ndash;8)</span>
              <input
                type="number"
                min={1}
                max={8}
                value={settings.speed}
                onChange={(event) => update({ speed: Number(event.target.value) })}
              />
            </label>
          </div>

          <div className="field-row">
            <label className="field">
              <span>Offset X (dots)</span>
              <input
                type="number"
                min={-200}
                max={200}
                value={settings.offsetXDots}
                onChange={(event) => update({ offsetXDots: Number(event.target.value) })}
              />
            </label>
            <label className="field">
              <span>Offset Y (dots)</span>
              <input
                type="number"
                min={-200}
                max={200}
                value={settings.offsetYDots}
                onChange={(event) => update({ offsetYDots: Number(event.target.value) })}
              />
            </label>
          </div>
          <p className="hint">
            Offsets nudge the whole label; 13 dots is about 1/16&Prime; at 203 DPI.
          </p>

          <label className="field">
            <span>Label gap (mm)</span>
            <input
              type="number"
              min={0}
              max={20}
              value={settings.gapMm}
              onChange={(event) => update({ gapMm: Number(event.target.value) })}
            />
          </label>

          {/*
            Adjusting a printer blind is miserable: every setting here is only
            verifiable by looking at a physical label. This keeps the loop to
            one click.
          */}
          <button
            type="button"
            className="primary"
            disabled={testing}
            onClick={async () => {
              setTesting(true);
              setError(await onTestPrint());
              setTesting(false);
            }}
          >
            {testing ? "Printing..." : "Print test label"}
          </button>
          <p className="hint">
            Prints a label with TOP at the top and an arrow pointing right. If TOP is at the bottom,
            switch Direction. If the corner ticks sit unevenly, adjust the offsets.
          </p>

          <button
            type="button"
            disabled={sameSettings(settings, DEFAULT_TSPL_SETTINGS)}
            onClick={() => {
              const previous = settings;
              setSettings({ ...DEFAULT_TSPL_SETTINGS });
              saveTsplSettings({ ...DEFAULT_TSPL_SETTINGS });
              // Calibrated offsets and darkness are fiddly to find again.
              notify({
                message: "Printer settings reset to defaults.",
                action: {
                  label: "Undo",
                  run: () => {
                    setSettings(previous);
                    saveTsplSettings(previous);
                  },
                },
              });
            }}
          >
            Reset to defaults
          </button>
        </>
      )}
    </div>
  );
}

/** Whether two printer settings are the same, field by field. */
export function sameSettings(a: TsplSettings, b: TsplSettings): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof TsplSettings)[]);
  return [...keys].every((key) => a[key] === b[key]);
}
