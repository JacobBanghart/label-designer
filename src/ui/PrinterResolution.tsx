/**
 * The Printer tab's resolution setting: 203 or 300 DPI, whichever the printer
 * is. Every label follows it (see printerDpi.ts), so it is asked once, here,
 * rather than per label.
 */

import { useId } from "react";

import { SUPPORTED_DPIS } from "../core/units.ts";
import { useT } from "../i18n/react.ts";

interface Props {
  dpi: number;
  onChange: (dpi: number) => void;
}

export function PrinterResolution({ dpi, onChange }: Props) {
  const t = useT();
  const id = useId();
  return (
    <div className="printer-panel">
      <h2>{t("print.resolution.heading")}</h2>
      <label className="field">
        <span>{t("print.checklist.resolution")}</span>
        <select
          value={dpi}
          aria-describedby={`${id}-hint`}
          onChange={(event) => onChange(Number(event.target.value))}
        >
          {SUPPORTED_DPIS.map((value) => (
            <option key={value} value={value}>
              {value === 203
                ? t("print.resolution.common", { dpi: String(value) })
                : t("print.resolution.dpi", { dpi: String(value) })}
            </option>
          ))}
        </select>
      </label>
      <p className="hint" id={`${id}-hint`}>
        {t("print.resolution.hint")}
      </p>
    </div>
  );
}
