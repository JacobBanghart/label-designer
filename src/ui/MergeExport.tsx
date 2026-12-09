/**
 * Exporting a whole merge run, wired into the Export menu.
 *
 * Kept out of App so the menu only gains two entries and one dialog. The
 * dialog carries every state a run can be in: asking first (how PNGs are named,
 * and the run's problems -- the same list, with the same jump-to-row links, as
 * the Data tab and the print confirmation), then rendering, with progress and
 * Cancel. Rows whose barcode will not encode are never exported; when some
 * can, the dialog offers the valid labels instead and says which rows it skips.
 */

import { useRef, useState, type ReactNode } from "react";

import type { LabelDocument } from "../core/document.ts";
import type { ZplSettings } from "../core/zpl.ts";
import { boundNames, type Dataset } from "../core/merge.ts";
import { download, fileStem } from "../editor/exporters.ts";
import {
  defaultNameColumn,
  recordCountLabel,
  recordFileNames,
  renderMergeRun,
  type MergeExportFormat,
  type MergeExportProgress,
} from "../editor/mergeExport.ts";
import type { ExportAction } from "./ExportMenu.tsx";
import { Modal } from "./Modal.tsx";
import {
  hasProblems,
  runGoLabel,
  skippedNote,
  skippedReport,
  type RunProblems,
} from "../editor/runProblems.ts";
import { measuredRunProblems, RunProblemsList } from "./RunProblemsList.tsx";
import { useT } from "../i18n/react.ts";

type DialogState =
  | { kind: "closed" }
  /** Before the run: PNG naming options, and the run's problems if any. */
  | { kind: "ask"; format: MergeExportFormat; problems: RunProblems }
  | { kind: "running"; format: MergeExportFormat; progress: MergeExportProgress };

/** "" in the select means name by record number. */
const BY_NUMBER = "";

interface Options {
  doc: LabelDocument;
  dataset: Dataset;
  /** A message for the status line, and how it went; null clears it. */
  onStatus: (message: string | null, tone: "success" | "error" | "info") => void;
  /** Show a record in the Data tab, for fixing a row that blocked the run. */
  onJumpToRow: (row: number) => void;
  /** The ZPL printer settings, read when a ZPL export starts. */
  zplSettings: () => ZplSettings;
}

/** What each format is called in the dialog: "Export 20 labels as PDF?" and so on. */
const FORMAT_NAMES: Record<MergeExportFormat, string> = {
  pdf: "PDF",
  "png-zip": ".zip",
  zpl: "ZPL",
};

export function useMergeExport({ doc, dataset, onStatus, onJumpToRow, zplSettings }: Options): {
  actions: ExportAction[];
  dialog: ReactNode;
} {
  const t = useT();
  const [state, setState] = useState<DialogState>({ kind: "closed" });
  const [nameColumn, setNameColumn] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const count = dataset.records.length;
  // The user's pick if it is still a column, else the design's first bound one.
  const column =
    nameColumn !== null && (nameColumn === BY_NUMBER || dataset.names.includes(nameColumn))
      ? nameColumn
      : (defaultNameColumn(doc, dataset) ?? BY_NUMBER);

  /** Run the export, leaving out the rows `problems` blocks (and saying so). */
  async function run(format: MergeExportFormat, problems: RunProblems) {
    const skipping = problems.blockedRows.length > 0;
    const rows = skipping ? problems.validRows : undefined;
    const total = rows?.length ?? count;
    const controller = new AbortController();
    abort.current = controller;
    setState({ kind: "running", format, progress: { phase: "rendering", done: 0, total } });
    onStatus(null, "info");
    try {
      const result = await renderMergeRun(doc, dataset, {
        format,
        nameColumn: column === BY_NUMBER ? null : column,
        rows,
        zpl: format === "zpl" ? zplSettings() : undefined,
        signal: controller.signal,
        onProgress: (progress) => setState({ kind: "running", format, progress }),
      });
      // Cancelled while the file was being assembled: still honour it.
      if (controller.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      if (!result.ok) {
        // The data changed under the dialog: ask again, with the new problems.
        setState({ kind: "ask", format, problems: measuredRunProblems(doc, dataset) });
        return;
      }
      download(result.bytes, result.filename, result.mimeType);
      setState({ kind: "closed" });
      onStatus(
        t("data.export.done", { count: result.count, file: result.filename }) +
          skippedReport(problems),
        "success",
      );
    } catch (err) {
      setState({ kind: "closed" });
      if (err instanceof DOMException && err.name === "AbortError") {
        onStatus(t("data.export.canceled"), "info");
      } else {
        const error = err instanceof Error ? err.message : String(err);
        onStatus(t("data.export.failed", { error }), "error");
      }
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
                ? t("data.export.pdfHint")
                : t("data.export.pdfHintUnbound"),
            run: () => {
              // Any problem -- a row that cannot print, or one that may not
              // print as meant -- is listed and asked about first.
              const problems = measuredRunProblems(doc, dataset);
              if (hasProblems(problems)) setState({ kind: "ask", format: "pdf", problems });
              else void run("pdf", problems);
            },
          },
          {
            id: "zpl-run",
            label: `ZPL (${recordCountLabel(count)}, .zpl)`,
            hint: t("data.export.zplHint"),
            run: () => {
              const problems = measuredRunProblems(doc, dataset);
              if (hasProblems(problems)) setState({ kind: "ask", format: "zpl", problems });
              else void run("zpl", problems);
            },
          },
          {
            id: "png-run",
            label: `${t("data.export.pngs")} (${recordCountLabel(count)}, .zip)`,
            hint: t("data.export.pngHint"),
            run: () =>
              setState({
                kind: "ask",
                format: "png-zip",
                problems: measuredRunProblems(doc, dataset),
              }),
          },
        ];

  const dialog =
    state.kind === "closed" ? null : (
      <RunDialog onClose={close} labelledBy="merge-export-title">
        {state.kind === "ask" && (
          <AskBody
            format={state.format}
            problems={state.problems}
            count={count}
            onCancel={close}
            onJump={jump}
            onGo={() => void run(state.format, state.problems)}
          >
            {state.format === "png-zip" && (
              <>
                <label className="field">
                  <span>{t("data.export.nameBy")}</span>
                  <select value={column} onChange={(event) => setNameColumn(event.target.value)}>
                    <option value={BY_NUMBER}>{t("data.export.byNumber")}</option>
                    {dataset.names.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="hint">
                  {t("data.export.example", {
                    names: recordFileNames(
                      dataset.records.slice(0, 2),
                      column === BY_NUMBER ? null : column,
                      fileStem(doc),
                    ).join(", "),
                  })}
                </p>
              </>
            )}
          </AskBody>
        )}

        {state.kind === "running" && (
          <>
            <h2 id="merge-export-title">
              {t("data.export.running", {
                format: state.format === "png-zip" ? "png" : FORMAT_NAMES[state.format],
              })}
            </h2>
            <progress
              aria-label={t("data.export.progress")}
              max={state.progress.total}
              value={state.progress.phase === "saving" ? state.progress.total : state.progress.done}
            />
            <p role="status" className="run-dialog-progress">
              {state.progress.phase === "rendering"
                ? t("data.export.rendering", {
                    done: state.progress.done + 1,
                    total: state.progress.total,
                  })
                : state.format === "pdf"
                  ? t("data.export.savingPdf")
                  : state.format === "zpl"
                    ? t("data.export.savingZpl")
                    : t("data.export.buildingZip")}
            </p>
            <div className="run-dialog-actions">
              <button type="button" onClick={close}>
                {t("data.cancel")}
              </button>
            </div>
          </>
        )}
      </RunDialog>
    );

  return { actions, dialog };
}

/**
 * Before a run: what it will make, its problems with links to their rows,
 * and the way ahead -- everything, "anyway" past soft problems, or only the
 * valid labels when some rows cannot print.
 */
function AskBody({
  format,
  problems,
  count,
  children,
  onCancel,
  onJump,
  onGo,
}: {
  format: MergeExportFormat;
  problems: RunProblems;
  count: number;
  children?: ReactNode;
  onCancel: () => void;
  onJump: (row: number) => void;
  onGo: () => void;
}) {
  const t = useT();
  const what = FORMAT_NAMES[format];
  const go = runGoLabel(problems, "Export", t("data.export.plain", { format: what }));
  const note = skippedNote(problems);
  const firstBlocked = problems.blockedRows[0];
  return (
    <form
      method="dialog"
      onSubmit={(event) => {
        event.preventDefault();
        if (go) onGo();
      }}
    >
      <h2 id="merge-export-title">
        {!go
          ? t("data.export.nothing")
          : format === "png-zip"
            ? t("data.export.askPng", { count })
            : t("data.export.ask", { count, format: what })}
      </h2>
      {children}
      <RunProblemsList problems={problems} onJumpToRow={onJump} />
      {note && <p className="hint">{note}</p>}
      <div className="run-dialog-actions">
        <button type="button" onClick={onCancel}>
          {t("data.cancel")}
        </button>
        {firstBlocked !== undefined && (
          <button type="button" onClick={() => onJump(firstBlocked)}>
            {t("data.export.goToRow", { row: firstBlocked + 1 })}
          </button>
        )}
        {go && (
          <button type="submit" className="primary">
            {go}
          </button>
        )}
      </div>
    </form>
  );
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
