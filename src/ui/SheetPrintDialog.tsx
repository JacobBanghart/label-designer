/**
 * Printing onto a label sheet: where on the sheet to start, how many sheets
 * the run takes, and how to set up the print dialog so nothing is scaled.
 *
 * Starting at a later position is how a partly used sheet gets finished: the
 * picture of the sheet greys out the labels already used and highlights the
 * ones this run fills. The next run starts where this one ended, remembered
 * per stock, so a sheet of 30 can be used ten labels at a time.
 */

import { useCallback, useId, useState } from "react";

import type { LabelSize, SheetLayout } from "../core/label.ts";
import { sheetCount, sheetSlots, slotsPerSheet } from "../editor/sheetLayout.ts";
import { Modal } from "./Modal.tsx";

export interface SheetPrintRequest {
  stock: LabelSize & { sheet: SheetLayout };
  /** Labels the run prints, copies included. */
  labels: number;
  /** A single label (no merge data), so "fill the sheet" makes sense. */
  canFill: boolean;
}

export interface SheetPrintAnswer {
  /** 0-based slot the first label goes in. */
  start: number;
  /** Print as many copies as fill the rest of the sheet, instead of `labels`. */
  fill: boolean;
}

const NEXT_KEY = "label-designer:sheet-next:";

export function rememberedStart(stockId: string, perSheet: number): number {
  try {
    const value = Number(localStorage.getItem(NEXT_KEY + stockId));
    return Number.isInteger(value) && value >= 0 && value < perSheet ? value : 0;
  } catch {
    return 0;
  }
}

export function rememberStart(stockId: string, start: number): void {
  try {
    localStorage.setItem(NEXT_KEY + stockId, String(start));
  } catch {
    // Only a convenience.
  }
}

interface Pending {
  request: SheetPrintRequest;
  resolve: (answer: SheetPrintAnswer | null) => void;
}

export function useSheetPrintDialog(
  onAlignmentTest: (stock: LabelSize & { sheet: SheetLayout }) => void,
) {
  const [pending, setPending] = useState<Pending | null>(null);

  const ask = useCallback(
    (request: SheetPrintRequest) =>
      new Promise<SheetPrintAnswer | null>((resolve) => {
        setPending((previous) => {
          previous?.resolve(null);
          return { request, resolve };
        });
      }),
    [],
  );

  const answer = (value: SheetPrintAnswer | null) => {
    pending?.resolve(value);
    setPending(null);
  };

  const dialog = pending && (
    <SheetPrintDialog
      request={pending.request}
      onAnswer={answer}
      onAlignmentTest={() => onAlignmentTest(pending.request.stock)}
    />
  );
  return { ask, dialog };
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function SheetPrintDialog({
  request,
  onAnswer,
  onAlignmentTest,
}: {
  request: SheetPrintRequest;
  onAnswer: (answer: SheetPrintAnswer | null) => void;
  onAlignmentTest: () => void;
}) {
  const { stock } = request;
  const layout = stock.sheet;
  const perSheet = slotsPerSheet(layout);
  const [start, setStart] = useState(() => rememberedStart(stock.id, perSheet));
  const [fill, setFill] = useState(false);
  const id = useId();
  const labels = fill ? perSheet - start : request.labels;
  const sheets = sheetCount(labels, layout, start);
  const paper = layout.paper === "a4" ? "A4" : "Letter";
  const slots = sheetSlots(layout);
  const row = Math.floor(start / layout.columns) + 1;
  const column = (start % layout.columns) + 1;

  return (
    <Modal
      className="confirm-dialog sheet-print"
      labelledBy={`${id}-title`}
      describedBy={`${id}-summary`}
      onClose={() => onAnswer(null)}
    >
      <form
        className="confirm-dialog-inner"
        onSubmit={(event) => {
          event.preventDefault();
          onAnswer({ start, fill });
        }}
      >
        <h2 id={`${id}-title`}>Print on {stock.label} sheets</h2>
        <div className="sheet-print-body">
          <div
            className="sheet-map"
            role="radiogroup"
            aria-label="Start at position"
            style={{ aspectRatio: `${layout.pageWidthIn} / ${layout.pageHeightIn}` }}
          >
            {slots.map((slot) => {
              const state =
                slot.index < start ? "used" : slot.index < start + labels ? "filled" : "empty";
              return (
                <button
                  key={slot.index}
                  type="button"
                  role="radio"
                  aria-checked={slot.index === start}
                  aria-label={`Position ${slot.index + 1}`}
                  title={`Start at position ${slot.index + 1}`}
                  className={`sheet-slot ${state}${slot.index === start ? " start" : ""}`}
                  tabIndex={slot.index === start ? 0 : -1}
                  style={{
                    left: `${(slot.xIn / layout.pageWidthIn) * 100}%`,
                    top: `${(slot.yIn / layout.pageHeightIn) * 100}%`,
                    width: `${(stock.widthIn / layout.pageWidthIn) * 100}%`,
                    height: `${(stock.heightIn / layout.pageHeightIn) * 100}%`,
                  }}
                  onClick={() => setStart(slot.index)}
                  onKeyDown={(event) => {
                    const step =
                      event.key === "ArrowRight"
                        ? 1
                        : event.key === "ArrowLeft"
                          ? -1
                          : event.key === "ArrowDown"
                            ? layout.columns
                            : event.key === "ArrowUp"
                              ? -layout.columns
                              : 0;
                    if (!step) return;
                    event.preventDefault();
                    const next = Math.max(0, Math.min(perSheet - 1, start + step));
                    setStart(next);
                    const map = event.currentTarget.parentElement;
                    (map?.children[next] as HTMLElement | undefined)?.focus();
                  }}
                />
              );
            })}
          </div>
          <div className="sheet-print-side">
            <label className="field">
              <span>Start at position</span>
              <input
                type="number"
                min={1}
                max={perSheet}
                step={1}
                value={start + 1}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  if (Number.isInteger(value) && value >= 1 && value <= perSheet) {
                    setStart(value - 1);
                  }
                }}
              />
            </label>
            <p className="hint">
              Row {row}, column {column}. Pick a later position to use up a partly used sheet.
            </p>
            {request.canFill && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={fill}
                  onChange={(event) => setFill(event.target.checked)}
                />
                Fill the rest of the sheet
              </label>
            )}
            <p id={`${id}-summary`} className="sheet-print-summary">
              {plural(labels, "label")} on {plural(sheets, "sheet")} of {perSheet}.
            </p>
          </div>
        </div>
        <div className="sheet-print-setup">
          <p>
            <strong>In the print dialog:</strong> paper <strong>{paper}</strong>, scale{" "}
            <strong>100%</strong> (&ldquo;Actual size&rdquo;), never &ldquo;Fit to page&rdquo;.
            Margins: <strong>None</strong> or Default.
          </p>
          <p className="hint">
            New to this stock or printer? Print the alignment test on plain paper first and hold it
            over a sheet against a light.
          </p>
        </div>
        <div className="confirm-dialog-actions">
          <button type="button" onClick={() => onAnswer(null)}>
            Cancel
          </button>
          <button type="button" onClick={onAlignmentTest}>
            Print alignment test
          </button>
          <button type="submit" className="primary" disabled={labels <= 0}>
            Print {plural(labels, "label")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
