/**
 * Exporting a whole merge run, wired into the Export menu.
 *
 * Kept out of App so the menu only gains two entries and one dialog. The
 * dialog carries every state a run can be in: choosing how PNGs are named,
 * rendering (with progress and Cancel), and refused because some records would
 * not print -- listing them with the same jump-to-row links the Data tab uses.
 * Records that will print but probably not as meant (a blank or cut-off bound
 * field) are listed the same way before the run, as a warning, not a refusal.
 */

import { useRef, useState, type ReactNode } from "react";

import type { LabelDocument } from "../core/document.ts";
import { boundNames, type Dataset, type RecordProblem } from "../core/merge.ts";
import { download, fileStem } from "../editor/exporters.ts";
import {
  blockedRunMessage,
  defaultNameColumn,
  recordCountLabel,
  recordFileNames,
  renderMergeRun,
  type MergeExportFormat,
  type MergeExportProgress,
} from "../editor/mergeExport.ts";
import type { ExportAction } from "./ExportMenu.tsx";
import { Modal } from "./Modal.tsx";
import { RecordWarnings, recordWarnings } from "./RecordWarnings.tsx";

type DialogState =
  | { kind: "closed" }
  | { kind: "options"; warnings: RecordProblem[] }
  | { kind: "warnings"; warnings: RecordProblem[] }
  | { kind: "running"; format: MergeExportFormat; progress: MergeExportProgress }
  | { kind: "blocked"; problems: RecordProblem[]; total: number };

/** "" in the select means name by record number. */
const BY_NUMBER = "";

interface Options {
  doc: LabelDocument;
  dataset: Dataset;
  onStatus: (message: string | null) => void;
  /** Show a record in the Data tab, for fixing a row that blocked the run. */
  onJumpToRow: (row: number) => void;
}

export function useMergeExport({ doc, dataset, onStatus, onJumpToRow }: Options): {
  actions: ExportAction[];
  dialog: ReactNode;
} {
  const [state, setState] = useState<DialogState>({ kind: "closed" });
  const [nameColumn, setNameColumn] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const count = dataset.records.length;
  // The user's pick if it is still a column, else the design's first bound one.
  const column =
    nameColumn !== null && (nameColumn === BY_NUMBER || dataset.names.includes(nameColumn))
      ? nameColumn
      : (defaultNameColumn(doc, dataset) ?? BY_NUMBER);

  async function run(format: MergeExportFormat) {
    const controller = new AbortController();
    abort.current = controller;
    setState({ kind: "running", format, progress: { phase: "rendering", done: 0, total: count } });
    onStatus(null);
    try {
      const result = await renderMergeRun(doc, dataset, {
        format,
        nameColumn: column === BY_NUMBER ? null : column,
        signal: controller.signal,
        onProgress: (progress) => setState({ kind: "running", format, progress }),
      });
      // Cancelled while the file was being assembled: still honour it.
      if (controller.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      if (!result.ok) {
        setState({ kind: "blocked", problems: result.problems, total: count });
        return;
      }
      download(result.bytes, result.filename, result.mimeType);
      setState({ kind: "closed" });
      onStatus(`Exported ${result.count} labels to ${result.filename}.`);
    } catch (err) {
      setState({ kind: "closed" });
      onStatus(
        err instanceof DOMException && err.name === "AbortError"
          ? "Export cancelled."
          : `Export failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      if (abort.current === controller) abort.current = null;
    }
  }

  function close() {
    abort.current?.abort();
    setState({ kind: "closed" });
  }

  function jump(row: number) {
    close();
    onJumpToRow(row);
  }

  const actions: ExportAction[] =
    count === 0
      ? []
      : [
          {
            id: "pdf-run",
            label: `PDF (${recordCountLabel(count)})`,
            hint:
              boundNames(doc).length > 0
                ? "One page per record"
                : "Nothing is bound to data yet, so every page is the same",
            run: () => {
              // Blank or cut-off bound text exports, but is asked about first.
              const warnings = recordWarnings(doc, dataset);
              if (warnings.length > 0) setState({ kind: "warnings", warnings });
              else void run("pdf");
            },
          },
          {
            id: "png-run",
            label: `PNGs (${recordCountLabel(count)}, .zip)`,
            hint: "1-bit, one file per record",
            run: () => setState({ kind: "options", warnings: recordWarnings(doc, dataset) }),
          },
        ];

  const dialog =
    state.kind === "closed" ? null : (
      <RunDialog onClose={close} labelledBy="merge-export-title">
        {state.kind === "options" && (
          <form
            method="dialog"
            onSubmit={(event) => {
              event.preventDefault();
              void run("png-zip");
            }}
          >
            <h2 id="merge-export-title">Export {count} PNGs</h2>
            <label className="field">
              <span>Name files by</span>
              <select value={column} onChange={(event) => setNameColumn(event.target.value)}>
                <option value={BY_NUMBER}>Record number</option>
                {dataset.names.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <p className="hint">
              For example{" "}
              {recordFileNames(
                dataset.records.slice(0, 2),
                column === BY_NUMBER ? null : column,
                fileStem(doc),
              ).join(", ")}
            </p>
            <RecordWarnings problems={state.warnings} total={count} onJumpToRow={jump} />
            <div className="run-dialog-actions">
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button type="submit" className="primary">
                {state.warnings.length > 0 ? "Export .zip anyway" : "Export .zip"}
              </button>
            </div>
          </form>
        )}

        {state.kind === "warnings" && (
          <>
            <h2 id="merge-export-title">Export {count} labels as PDF?</h2>
            <RecordWarnings problems={state.warnings} total={count} onJumpToRow={jump} />
            <div className="run-dialog-actions">
              <button type="button" onClick={close}>
                Cancel
              </button>
              <button type="button" className="primary" onClick={() => void run("pdf")}>
                Export PDF anyway
              </button>
            </div>
          </>
        )}

        {state.kind === "running" && (
          <>
            <h2 id="merge-export-title">Exporting {state.format === "pdf" ? "PDF" : "PNGs"}</h2>
            <progress
              aria-label="Export progress"
              max={state.progress.total}
              value={state.progress.phase === "saving" ? state.progress.total : state.progress.done}
            />
            <p role="status" className="run-dialog-progress">
              {state.progress.phase === "rendering"
                ? `Rendering ${state.progress.done + 1} of ${state.progress.total}…`
                : state.format === "pdf"
                  ? "Saving the PDF…"
                  : "Building the zip…"}
            </p>
            <div className="run-dialog-actions">
              <button type="button" onClick={close}>
                Cancel
              </button>
            </div>
          </>
        )}

        {state.kind === "blocked" && (
          <>
            <h2 id="merge-export-title">Nothing exported</h2>
            <div className="warning" role="alert">
              <strong>{blockedRunMessage(state.problems, state.total)}</strong>
              <ul>
                {state.problems.slice(0, 5).map((problem, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        onJumpToRow(problem.row);
                      }}
                    >
                      Row {problem.row + 1}
                    </button>
                    : {problem.message}
                  </li>
                ))}
              </ul>
              {state.problems.length > 5 && <p>…and {state.problems.length - 5} more.</p>}
            </div>
            <div className="run-dialog-actions">
              <button type="button" onClick={close}>
                Close
              </button>
            </div>
          </>
        )}
      </RunDialog>
    );

  return { actions, dialog };
}

/**
 * The run dialog, on the shared Modal: focus is trapped and returns to the
 * Export menu afterwards, and Escape closes -- which for a running export
 * means cancel.
 */
function RunDialog({
  children,
  onClose,
  labelledBy,
}: {
  children: ReactNode;
  onClose: () => void;
  labelledBy: string;
}) {
  return (
    <Modal className="run-dialog" labelledBy={labelledBy} onClose={onClose}>
      {children}
    </Modal>
  );
}
