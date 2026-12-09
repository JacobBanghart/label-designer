/**
 * Which sheet of a workbook to import, asked only when more than one sheet
 * has data.
 *
 * A radio group like the PDF page picker: the first sheet is chosen to begin
 * with, so Enter straight away imports what a one-sheet file would. Each
 * sheet shows its size and its first row, since sheet names ("Sheet1",
 * "Sheet2") rarely say which one holds the labels.
 */

import { useCallback, useState } from "react";

import type { PickSheet, SheetChoice } from "../editor/mergeData.ts";
import { Modal } from "./Modal.tsx";

interface Pending {
  sheets: readonly SheetChoice[];
  fileName: string;
  resolve: (index: number | null) => void;
}

export function useSheetPicker(): { pick: PickSheet; dialog: React.ReactNode } {
  const [pending, setPending] = useState<Pending | null>(null);

  const pick = useCallback<PickSheet>(
    (sheets, fileName) =>
      new Promise((resolve) => {
        setPending((previous) => {
          previous?.resolve(null);
          return { sheets, fileName, resolve };
        });
      }),
    [],
  );

  const answer = (index: number | null) => {
    pending?.resolve(index);
    setPending(null);
  };

  const dialog = pending && (
    <SheetDialog sheets={pending.sheets} fileName={pending.fileName} onAnswer={answer} />
  );
  return { pick, dialog };
}

/** "12 rows, 4 columns": data rows, not counting the header. */
export function sheetSummary(sheet: SheetChoice): string {
  const rows = Math.max(0, sheet.rows.length - 1);
  const columns = Math.max(0, ...sheet.rows.map((row) => row.length));
  return `${rows} ${rows === 1 ? "row" : "rows"}, ${columns} ${columns === 1 ? "column" : "columns"}`;
}

function SheetDialog({
  sheets,
  fileName,
  onAnswer,
}: {
  sheets: readonly SheetChoice[];
  fileName: string;
  onAnswer: (index: number | null) => void;
}) {
  const [chosen, setChosen] = useState(0);
  return (
    <Modal
      className="confirm-dialog sheet-picker"
      labelledBy="sheet-picker-title"
      describedBy="sheet-picker-detail"
      onClose={() => onAnswer(null)}
    >
      <form
        className="confirm-dialog-inner"
        onSubmit={(event) => {
          event.preventDefault();
          onAnswer(chosen);
        }}
      >
        <h2 id="sheet-picker-title">Which sheet?</h2>
        <p id="sheet-picker-detail">
          {fileName} has {sheets.length} sheets with data. Its first row becomes the variable names.
        </p>
        <fieldset className="sheet-choices">
          <legend className="visually-hidden">Sheet</legend>
          {sheets.map((sheet, index) => (
            <label
              key={index}
              className={index === chosen ? "sheet-choice active" : "sheet-choice"}
            >
              <input
                type="radio"
                name="sheet"
                checked={index === chosen}
                onChange={() => setChosen(index)}
              />
              <span className="sheet-choice-text">
                <span className="sheet-choice-name">{sheet.name}</span>
                <span className="sheet-choice-meta">{sheetSummary(sheet)}</span>
                {sheet.rows[0] && (
                  <span className="sheet-choice-head">
                    {sheet.rows[0].filter((cell) => cell.trim() !== "").join(" · ")}
                  </span>
                )}
              </span>
            </label>
          ))}
        </fieldset>
        <div className="confirm-dialog-actions">
          <button type="button" onClick={() => onAnswer(null)}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Import {sheets[chosen]?.name ?? "sheet"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
