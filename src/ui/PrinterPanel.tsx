/**
 * Direct USB printer connection and its settings.
 *
 * These settings describe the hardware, not the label, so they live per printer
 * rather than in a document -- and they are exactly the knobs that were
 * previously locked inside a driver: rotation, darkness, media gap, and
 * registration offset. Which of them exist depends on the printer's language
 * (TSPL, ZPL or ESC/POS), so only those are shown.
 */

import { useId, useState } from "react";

import { DEFAULT_ESCPOS_SETTINGS, type EscPosSettings } from "../core/escpos.ts";
import { RECEIPT_ROLLS } from "../core/label.ts";
import { DEFAULT_TSPL_SETTINGS, type TsplSettings } from "../core/tspl.ts";
import { DEFAULT_ZPL_SETTINGS, type ZplSettings } from "../core/zpl.ts";
import type { MessageId } from "../i18n/index.ts";
import { rich, useT } from "../i18n/react.ts";
import {
  effectiveLanguage,
  loadProfile,
  PRINTER_LANGUAGES,
  profileKey,
  saveProfile,
  suggestionReason,
  type DeviceIdentity,
  type PrinterLanguage,
  type PrinterProfile,
} from "../transports/webusb/profile.ts";
import { PRINTER_REPORT_URL } from "../site/links.ts";
import type { ToastOptions } from "./Toast.tsx";
import type { UsbPrinter } from "./useUsbPrinter.ts";
import { FieldGroup } from "./FieldGroup.tsx";

interface Props {
  usb: UsbPrinter;
  /** Opens the setup dialog (the toolbar's USB button opens the same one). */
  onShowSetup: () => void;
  /** Shows a notice, with an Undo where the change can be taken back. */
  notify: (options: ToastOptions) => void;
  /** Prints a calibration label with the settings as they currently stand. */
  onTestPrint: () => Promise<string | null>;
  /**
   * Whether the open label is receipt paper, which suggests ESC/POS for a
   * printer whose language has not been picked. Print makes the same call
   * from the label's width (isReceiptWidth).
   */
  receiptStock: boolean;
  /**
   * Width of the open label's printable area in millimetres (a receipt's
   * side bands left out), to warn when a receipt printhead cannot reach it.
   */
  printableWidthMm: number;
}

export function PrinterPanel({
  usb,
  onShowSetup,
  notify,
  onTestPrint,
  receiptStock,
  printableWidthMm,
}: Props) {
  const t = useT();
  const { device } = usb;
  // A failed test print; a failed connect is the hook's (usb.error).
  const [error, setError] = useState<string | null>(null);

  if (usb.notice) {
    return (
      <div className="printer-panel">
        <h2>{t("print.usb.heading")}</h2>
        <p className="hint">{usb.notice}</p>
      </div>
    );
  }

  return (
    <div className="printer-panel" id="direct-usb">
      <h2>{t("print.usb.heading")}</h2>

      {device ? (
        <p className="hint">
          {rich(
            device.manufacturerName
              ? t("print.usb.connectedMaker", {
                  name: device.productName ?? t("print.usb.printer"),
                  maker: device.manufacturerName,
                })
              : t("print.usb.connected", { name: device.productName ?? t("print.usb.printer") }),
            { b: (text) => <strong>{text}</strong> },
          )}
        </p>
      ) : (
        <p className="hint">{t("print.usb.intro")}</p>
      )}

      {device ? (
        <button type="button" onClick={() => void usb.connect()}>
          {t("print.usb.change")}
        </button>
      ) : (
        // Through the setup steps, not straight to the chooser: on Linux the
        // connect fails until the driver lets go of the printer.
        <button type="button" onClick={onShowSetup}>
          {t("print.usb.setUp")}
        </button>
      )}
      {device && typeof device.forget === "function" && (
        <button
          type="button"
          onClick={async () => {
            const name = await usb.forget();
            if (name === null) return;
            setError(null);
            notify({
              message: t("print.usb.forgot", { name }),
            });
          }}
        >
          {t("print.usb.forget")}
        </button>
      )}

      {(error ?? usb.error) && (
        <p className="error" role="alert">
          {error ?? usb.error}
        </p>
      )}

      {device && (
        <>
          {/* For one print through the system dialog instead, the arrow
              beside Print offers it. */}
          <p className="hint">{t("print.usb.connectedHint")}</p>
          {/* Keyed by printer: each keeps its own language and calibration. */}
          <DeviceSettings
            key={profileKey(device)}
            device={device}
            receiptStock={receiptStock}
            printableWidthMm={printableWidthMm}
            notify={notify}
            onTestPrint={async () => {
              setError(await onTestPrint());
            }}
          />
        </>
      )}
    </div>
  );
}

interface DeviceSettingsProps {
  /** The printer: a USB device, a serial port's identity, or the text queue's. */
  device: DeviceIdentity;
  receiptStock: boolean;
  printableWidthMm: number;
  notify: (options: ToastOptions) => void;
  onTestPrint: () => Promise<void>;
  /**
   * The one language this printer can be used in, for a route that carries
   * only that (the text queue: ZPL). Hides the language choice.
   */
  only?: PrinterLanguage;
}

/**
 * A printer's language and the settings that language has. Used for USB
 * printers here, and for serial ports and the text queue in their sections.
 */
export function DeviceSettings({
  device,
  receiptStock,
  printableWidthMm,
  notify,
  onTestPrint,
  only,
}: DeviceSettingsProps) {
  const t = useT();
  const [profile, setProfile] = useState<PrinterProfile>(() => loadProfile(device));
  const [testing, setTesting] = useState(false);
  // Unique per instance: USB, serial and the text queue can all be on screen.
  const uid = useId();
  const language = only ?? effectiveLanguage(profile, device, receiptStock);

  const save = (next: PrinterProfile) => {
    setProfile(next);
    saveProfile(device, next);
  };
  const tspl = (patch: Partial<TsplSettings>) =>
    save({ ...profile, tspl: { ...profile.tspl, ...patch } });
  const zpl = (patch: Partial<ZplSettings>) =>
    save({ ...profile, zpl: { ...profile.zpl, ...patch } });
  const escpos = (patch: Partial<EscPosSettings>) =>
    save({ ...profile, escpos: { ...profile.escpos, ...patch } });

  const defaults = DEFAULTS[language];
  const current = profile[language];

  return (
    <>
      {!only && (
        <div className="field">
          <span id={`${uid}-printer-language-label`}>{t("print.device.language")}</span>
          <div className="segmented" role="group" aria-labelledby={`${uid}-printer-language-label`}>
            {PRINTER_LANGUAGES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={language === id}
                className={language === id ? "active" : ""}
                onClick={() => save({ ...profile, language: id })}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="hint">
            {t(LANGUAGE_HINTS[language])}
            {profile.language === undefined &&
              ` ${t("print.device.suggested", { reason: suggestionReason(device, receiptStock) })}`}
          </p>
        </div>
      )}

      {language === "tspl" && (
        <>
          <Direction
            flipped={profile.tspl.direction === 1}
            onChange={(f) => tspl({ direction: f ? 1 : 0 })}
          />
          <div className="field-row">
            <NumberField
              label={t("print.device.darkness", { max: 15 })}
              min={0}
              max={15}
              value={profile.tspl.density}
              onChange={(v) => tspl({ density: v })}
            />
            <NumberField
              label={t("print.device.speedTspl")}
              min={1}
              max={8}
              value={profile.tspl.speed}
              onChange={(v) => tspl({ speed: v })}
            />
          </div>
          <Offsets
            x={profile.tspl.offsetXDots}
            y={profile.tspl.offsetYDots}
            onChange={(x, y) => tspl({ offsetXDots: x, offsetYDots: y })}
          />
          <NumberField
            label={t("print.device.gap")}
            min={0}
            max={20}
            value={profile.tspl.gapMm}
            onChange={(v) => tspl({ gapMm: v })}
          />
        </>
      )}

      {language === "zpl" && (
        <>
          <Direction flipped={profile.zpl.inverted} onChange={(f) => zpl({ inverted: f })} />
          <div className="field-row">
            <NumberField
              label={t("print.device.darkness", { max: 30 })}
              min={0}
              max={30}
              value={profile.zpl.darkness}
              onChange={(v) => zpl({ darkness: v })}
            />
            <NumberField
              label={t("print.device.speedZpl")}
              min={1}
              max={14}
              value={profile.zpl.speedIps}
              onChange={(v) => zpl({ speedIps: v })}
            />
          </div>
          <Offsets
            x={profile.zpl.offsetXDots}
            y={profile.zpl.offsetYDots}
            onChange={(x, y) => zpl({ offsetXDots: x, offsetYDots: y })}
          />
          <p className="hint">{t("print.device.zplGap")}</p>
        </>
      )}

      {language === "escpos" && (
        <>
          <div className="field">
            <span id={`${uid}-receipt-paper-label`}>{t("print.device.paperWidth")}</span>
            <div className="segmented" role="group" aria-labelledby={`${uid}-receipt-paper-label`}>
              {([80, 58] as const).map((mm) => (
                <button
                  key={mm}
                  type="button"
                  aria-pressed={profile.escpos.paperMm === mm}
                  className={profile.escpos.paperMm === mm ? "active" : ""}
                  onClick={() => escpos({ paperMm: mm })}
                >
                  {t("print.device.mm", { mm })}
                </button>
              ))}
            </div>
            <p className="hint">
              {t("print.device.printsMiddle", { mm: RECEIPT_PRINTABLE_MM[profile.escpos.paperMm] })}
            </p>
            {/* Clipping is silent on the printer, so say it here. */}
            {printableWidthMm > RECEIPT_PRINTABLE_MM[profile.escpos.paperMm] + 0.5 && (
              <p className="error">
                {t("print.device.tooWide", {
                  width: Math.round(printableWidthMm),
                  mm: RECEIPT_PRINTABLE_MM[profile.escpos.paperMm],
                })}
              </p>
            )}
          </div>
          <div className="field">
            <span id={`${uid}-receipt-end-label`}>{t("print.device.afterReceipt")}</span>
            <div className="segmented" role="group" aria-labelledby={`${uid}-receipt-end-label`}>
              {([true, false] as const).map((cut) => (
                <button
                  key={String(cut)}
                  type="button"
                  aria-pressed={profile.escpos.cut === cut}
                  className={profile.escpos.cut === cut ? "active" : ""}
                  onClick={() => escpos({ cut })}
                >
                  {cut ? t("print.device.cut") : t("print.device.feed")}
                </button>
              ))}
            </div>
          </div>
          {!profile.escpos.cut && (
            <NumberField
              label={t("print.device.feedLines")}
              min={0}
              max={20}
              value={profile.escpos.feedLines}
              onChange={(v) => escpos({ feedLines: v })}
            />
          )}
          <p className="hint">{t("print.device.continuous")}</p>
        </>
      )}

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
          await onTestPrint();
          setTesting(false);
        }}
      >
        {testing ? t("print.device.printing") : t("print.device.testPrint")}
      </button>
      <p className="hint">
        {language === "escpos" ? t("print.device.testHintReceipt") : t("print.device.testHint")}
      </p>
      <p className="hint">
        {rich(t("print.device.report"), {
          link: (text) => (
            <a href={PRINTER_REPORT_URL} target="_blank" rel="noopener">
              {text}
            </a>
          ),
        })}
      </p>

      <button
        type="button"
        disabled={sameSettings(current, defaults)}
        onClick={() => {
          const previous = profile;
          save({ ...profile, [language]: { ...defaults } });
          // Calibrated offsets and darkness are fiddly to find again.
          notify({
            message: t("print.device.resetDone", { language: LANGUAGE_NAMES[language] }),
            action: { label: t("print.device.undo"), run: () => save(previous) },
          });
        }}
      >
        {t("print.device.reset")}
      </button>
    </>
  );
}

const LANGUAGE_NAMES: Record<PrinterLanguage, string> = {
  tspl: "TSPL",
  zpl: "ZPL",
  escpos: "ESC/POS",
};

/** Printable width of each receipt roll, from RECEIPT_ROLLS. */
const RECEIPT_PRINTABLE_MM: Record<80 | 58, number> = {
  80: RECEIPT_ROLLS.find((r) => r.widthMm === 80)!.printableMm,
  58: RECEIPT_ROLLS.find((r) => r.widthMm === 58)!.printableMm,
};

const LANGUAGE_HINTS: Record<PrinterLanguage, MessageId> = {
  tspl: "print.device.hintTspl",
  zpl: "print.device.hintZpl",
  escpos: "print.device.hintEscpos",
};

const DEFAULTS = {
  tspl: DEFAULT_TSPL_SETTINGS,
  zpl: DEFAULT_ZPL_SETTINGS,
  escpos: DEFAULT_ESCPOS_SETTINGS,
} as const;

/** Normal or Flipped 180 degrees. */
function Direction({
  flipped,
  onChange,
}: {
  flipped: boolean;
  onChange: (flipped: boolean) => void;
}) {
  const t = useT();
  return (
    <FieldGroup label={t("print.device.direction")}>
      <div className="segmented">
        {([false, true] as const).map((value) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={flipped === value}
            className={flipped === value ? "active" : ""}
            onClick={() => onChange(value)}
          >
            {value ? t("print.device.flipped") : t("print.device.normal")}
          </button>
        ))}
      </div>
      {/* This is the setting that was unreachable through the print
          dialog and made 2x1 stock print upside down. */}
      <p className="hint">{t("print.device.flippedHint")}</p>
    </FieldGroup>
  );
}

function Offsets({
  x,
  y,
  onChange,
}: {
  x: number;
  y: number;
  onChange: (x: number, y: number) => void;
}) {
  const t = useT();
  return (
    <>
      <div className="field-row">
        <NumberField
          label={t("print.device.offsetX")}
          min={-200}
          max={200}
          value={x}
          onChange={(v) => onChange(v, y)}
        />
        <NumberField
          label={t("print.device.offsetY")}
          min={-200}
          max={200}
          value={y}
          onChange={(v) => onChange(x, v)}
        />
      </div>
      <p className="hint">{t("print.device.offsetHint")}</p>
    </>
  );
}

function NumberField({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

/** Whether two printer settings are the same, field by field. */
export function sameSettings<T extends object>(a: T, b: T): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as (keyof T)[]);
  return [...keys].every((key) => a[key] === b[key]);
}
