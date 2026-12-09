/**
 * The print checklist (see printChecklist.ts), as shown in the Print tips
 * popover, the print confirmation, and the Printer tab.
 */

import { printChecklist, type PrintChecklistInput } from "./printChecklist.ts";

interface Props extends PrintChecklistInput {
  /** Export the label as a PDF; offered on phones and tablets (see printChecklist). */
  onExportPdf?: () => void;
}

export function PrintChecklist({ onExportPdf, ...props }: Props) {
  const list = printChecklist(props);
  return (
    <div className="print-checklist">
      <p className="hint">{list.intro}</p>
      <dl>
        {list.steps.map((step) => (
          <div key={step.setting}>
            <dt>{step.setting}</dt>
            <dd>{step.value}</dd>
          </div>
        ))}
      </dl>
      {list.tip && <p className="hint print-checklist-tip">{list.tip}</p>}
      {list.alternative && <p className="hint">{list.alternative}</p>}
      {list.exportPdf && onExportPdf && (
        <button type="button" className="print-checklist-export" onClick={onExportPdf}>
          Export PDF
        </button>
      )}
    </div>
  );
}
