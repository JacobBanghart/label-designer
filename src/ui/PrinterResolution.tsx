/**
 * The Printer tab's resolution setting: 203 or 300 DPI, whichever the printer
 * is. Every label follows it (see printerDpi.ts), so it is asked once, here,
 * rather than per label.
 */

import { useId } from "react";

import { SUPPORTED_DPIS } from "../core/units.ts";

interface Props {
  dpi: number;
  onChange: (dpi: number) => void;
}

export function PrinterResolution({ dpi, onChange }: Props) {
  const id = useId();
  return (
    <div className="printer-panel">
      <h2>Printer</h2>
      <label className="field">
        <span>Resolution</span>
        <select
          value={dpi}
          aria-describedby={`${id}-hint`}
          onChange={(event) => onChange(Number(event.target.value))}
        >
          {SUPPORTED_DPIS.map((value) => (
            <option key={value} value={value}>
              {value} DPI{value === 203 ? " (most printers)" : ""}
            </option>
          ))}
        </select>
      </label>
      <p className="hint" id={`${id}-hint`}>
        Find it on the printer&rsquo;s label or spec sheet. Labels follow it and keep their physical
        size, so the same design prints the same on either.
      </p>
    </div>
  );
}
