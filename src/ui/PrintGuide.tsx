/**
 * The Printer tab's print checklist: the same list as the "ⓘ" beside Print,
 * left open where printing is set up, with the switch for the reminder shown
 * before a dialog print.
 */

import { PrintChecklist } from "./PrintChecklist.tsx";
import type { PrintChecklistInput } from "./printChecklist.ts";

interface Props {
  checklist: PrintChecklistInput;
  /** Whether the checklist is shown before a print goes to the dialog. */
  reminder: boolean;
  onReminderChange: (on: boolean) => void;
  onExportPdf?: () => void;
}

export function PrintGuide({ checklist, reminder, onReminderChange, onExportPdf }: Props) {
  return (
    <section className="printer-panel print-guide" aria-labelledby="print-guide-title">
      <h2 id="print-guide-title">Print checklist</h2>
      <PrintChecklist {...checklist} inPrinterTab onExportPdf={onExportPdf} />
      {checklist.route === "dialog" && (
        <label className="check">
          <input
            type="checkbox"
            checked={reminder}
            onChange={(event) => onReminderChange(event.target.checked)}
          />
          Show this before printing
        </label>
      )}
    </section>
  );
}
