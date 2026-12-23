/**
 * Print: from the click to the labels leaving, kept out of App.
 *
 * Before anything prints it works out the plan (ui/printPlan.ts): a merge
 * run's problems, from the same list the Data tab and the export dialog show,
 * and the label's own (elements past the edge, text that doesn't fit, images
 * that lose their ink, barcodes that won't encode). Whenever any exist it
 * asks, in one dialog that lists them with their one-click fixes -- for a
 * single label too, which used to print with no question at all. The dialog
 * is live: a fix applied in it updates the list and the go-ahead button, and
 * the print uses the document as it stands when the user says go.
 *
 * The once-a-session print checklist for the dialog route is the same dialog,
 * so a print never stacks two questions.
 */

import { useCallback, useMemo, useRef, useState, type Dispatch } from "react";

import type { LabelDocument } from "../core/document.ts";
import type { MonoRaster } from "../core/raster.ts";
import { documentStock, documentSheet, type LabelSize, type SheetLayout } from "../core/label.ts";
import { boundNames, resolveDocument, type Dataset } from "../core/merge.ts";
import { getTransport, printAll } from "../core/transport.ts";
import { labelProblems, type LabelFix, type LabelProblem } from "../editor/labelProblems.ts";
import { onlyRows, runProblems, skippedReport, type RunProblems } from "../editor/runProblems.ts";
import type { EditorAction } from "../editor/store.ts";
import { t } from "../i18n/index.ts";
import { useT } from "../i18n/react.ts";
import { rasterizeDocument } from "../raster/index.ts";
import { getGrantedDevice } from "../transports/webusb/index.ts";
import { getGrantedPort, portIdentity } from "../transports/webserial/index.ts";
import type { DeviceIdentity } from "../transports/webusb/profile.ts";
import { reportPrint, reportPrintCrash } from "./printerStats.ts";
import { printStarted } from "../site/crashReports.ts";
import { TELEMETRY_BUILD } from "../site/telemetry.ts";
import { countAction } from "../site/usageStats.ts";
import { isWindows } from "../transports/webusb/windows.ts";
import { layOutSheets, nextStart, slotsPerSheet } from "../editor/sheetLayout.ts";
import { printAlignmentSheet, printSheets } from "../transports/pdf/sheets.ts";
import { rememberStart, useSheetPrintDialog } from "./SheetPrintDialog.tsx";
import { LabelProblemsList } from "./LabelProblemsList.tsx";
import { Modal } from "./Modal.tsx";
import { PrintChecklist } from "./PrintChecklist.tsx";
import type { PrintChecklistInput } from "./printChecklist.ts";
import { printedMessage, renderingMessage } from "./printMessages.ts";
import { printPlan, type PrintPlan } from "./printPlan.ts";
import type { PrintReminder } from "./PrintReminder.tsx";
import { RunProblemsList } from "./RunProblemsList.tsx";
import type { ShowStatus } from "./status.ts";
import { measureContext } from "./textMeasure.ts";
import { useInkLossIds } from "./useImageInk.ts";

type Only = "current" | undefined;

/** A print's plan, and the problems it was made from. */
interface Checked {
  plan: PrintPlan;
  run: RunProblems | null;
  label: LabelProblem[];
}

interface Pending {
  only: Only;
  /** Show the dialog-route checklist (the once-a-session reminder). */
  checklist: boolean;
  resolve: (checked: Checked | null) => void;
}

interface Options {
  doc: LabelDocument;
  /** `doc` resolved against the previewed record: what a single label prints. */
  resolvedDoc: LabelDocument;
  dataset: Dataset;
  /** The previewed record, for "Print this record only". */
  recordIndex: number;
  copies: number;
  /**
   * Where Print goes unless told otherwise: a connected USB printer or serial
   * port ("usb", "serial"), the Windows text queue ("text"), or the dialog.
   */
  route: PrintTarget;
  /** The serial port's name, for the report after printing. */
  serialName?: string | null;
  /**
   * Windows refused the USB printer ("Access denied"): show the Windows
   * options rather than leaving it at an error.
   */
  onUsbBlocked?: () => void;
  /** A print went out. */
  onPrinted?: () => void;
  /** The browser's handle to the USB printer died; only a reload gets a new one. */
  onUsbStale?: () => void;
  printGuide: PrintChecklistInput;
  reminder: PrintReminder;
  dispatch: Dispatch<EditorAction>;
  showStatus: ShowStatus;
  /** Show a record in the Data tab. */
  onJumpToRow: (row: number) => void;
  /** Export a PDF instead, offered in the checklist on phones and tablets. */
  onExportPdf?: () => void;
}

export type PrintTarget = "usb" | "serial" | "text" | "dialog";

/** "Print failed: <why>", for the status line. */
function printFailed(message: string | undefined): string {
  return t("print.flow.failed", { message: message ?? t("print.flow.unknownError") });
}

/** Each route's name in the printer stats. */
const STATS_ROUTE = {
  usb: "usb",
  serial: "serial",
  text: "textqueue",
  dialog: "dialog",
} as const satisfies Record<PrintTarget, string>;

/** The printer a direct print went to, for the stats; null for the dialog routes. */
async function statsDevice(target: PrintTarget): Promise<DeviceIdentity | null> {
  try {
    if (target === "usb") return await getGrantedDevice();
    if (target === "serial") {
      const port = await getGrantedPort();
      return port && portIdentity(port);
    }
  } catch {
    // Stats only: an unknown printer is still a count.
  }
  return null;
}

/**
 * A print that threw: a bug of ours. Sends its crash report and, unless the
 * print's outcome was already counted (`printed` null), its print_result
 * with `code`; both after the fact and never awaited.
 */
function reportCrashed(
  error: unknown,
  target: PrintTarget,
  code: "render_failed" | "crashed",
  doc: LabelDocument,
  printed: { copies: number; records: number } | null,
): void {
  if (!TELEMETRY_BUILD) return;
  void statsDevice(target).then((device) => {
    reportPrintCrash(error, { transport: STATS_ROUTE[target], device, doc, code });
    if (printed)
      reportPrint({ transport: STATS_ROUTE[target], device, doc, ...printed, result: code });
  });
}

const TRANSPORT_FOR: Record<PrintTarget, string> = {
  usb: "webusb",
  serial: "webserial",
  text: "zpl-text",
  dialog: "pdf",
};

/**
 * What a click on Print asks for. `only: "current"` prints the previewed
 * record alone; `via: "dialog"` goes through the system print dialog even
 * though a USB printer is connected (the menu beside Print).
 */
export interface PrintRequest {
  only?: "current";
  via?: "dialog";
}

export function usePrintFlow(options: Options): {
  print: (request?: PrintRequest) => Promise<void>;
  dialog: React.ReactNode;
} {
  const { doc, resolvedDoc, dataset, recordIndex, copies, dispatch } = options;
  const [pending, setPending] = useState<Pending | null>(null);
  const [dontShow, setDontShow] = useState(false);
  const inkLossIds = useInkLossIds(resolvedDoc.elements);

  const merging = dataset.records.length > 0 && boundNames(doc).length > 0;

  const sheetDialog = useSheetPrintDialog(
    useCallback(
      (stock: LabelSize & { sheet: SheetLayout }) => {
        void printAlignmentSheet({
          layout: stock.sheet,
          name: stock.label,
          widthIn: stock.widthIn,
          heightIn: stock.heightIn,
          cornerRadiusIn: stock.cornerRadiusIn ?? 0,
        }).then((result) => {
          if (!result.ok) options.showStatus("error", printFailed(result.message));
        });
      },
      [options.showStatus],
    ),
  );
  const askSheet = useRef(sheetDialog.ask);
  askSheet.current = sheetDialog.ask;

  /** The plan for a print of `only`, from the document as it is right now. */
  const planFor = useCallback(
    (only: Only): Checked => {
      const measure = measureContext();
      if (!merging) {
        const label = labelProblems(resolvedDoc, { measure, inkLossIds });
        return { plan: printPlan({ run: null, label, copies }), run: null, label };
      }
      const rows =
        only === "current" && dataset.records[recordIndex]
          ? [recordIndex]
          : dataset.records.map((_, row) => row);
      const run = onlyRows(runProblems(doc, dataset, measure), rows);
      const label = labelProblems(doc, { measure, inkLossIds, merging: true });
      return { plan: printPlan({ run, label, copies }), run, label };
    },
    [merging, doc, resolvedDoc, dataset, recordIndex, copies, inkLossIds],
  );

  // Everything the print needs once the user says go, as it is by then.
  const latest = useRef(options);
  latest.current = options;
  const planRef = useRef(planFor);
  planRef.current = planFor;

  const print = useCallback(async (request: PrintRequest = {}) => {
    countAction("print_clicked");
    const { only } = request;
    const { reminder, showStatus } = latest.current;
    // Sheet stock is for an office printer: always the print dialog.
    const sheet = documentSheet(latest.current.doc);
    // Prefer the direct connection when there is one: it skips the dialog, the
    // OS driver, and every layer that has caused a printing bug here.
    const target: PrintTarget = request.via === "dialog" || sheet ? "dialog" : latest.current.route;
    const direct = target === "usb" || target === "serial";
    const transport = getTransport(TRANSPORT_FOR[target]);
    if (!transport) {
      showStatus("error", t("print.flow.noTransport"));
      reportPrint({
        transport: STATS_ROUTE[target],
        device: null,
        doc: latest.current.doc,
        copies: latest.current.copies,
        records: 1,
        result: "no_transport",
      });
      return;
    }

    // Anything below that throws is a bug of ours. It still counts as a
    // print that crashed, with a crash report, rather than vanishing.
    try {
      let checked = planRef.current(only);
      // The once-a-session checklist is for the image dialog; the text queue's
      // dialog needs only its queue picked, which its own setup says, and the
      // sheet dialog below carries its own print-dialog instructions.
      const checklist = target === "dialog" && !sheet && reminder.due();
      if (checked.plan.ask || checklist) {
        if (checklist) reminder.markShown();
        setDontShow(false);
        const answer = await new Promise<Checked | null>((resolve) => {
          setPending((previous) => {
            previous?.resolve(null);
            return { only, checklist, resolve };
          });
        });
        if (!answer) return;
        checked = answer;
      }
      const { plan, run } = checked;

      let placement: { start: number; fill: boolean } | null = null;
      if (sheet) {
        const stock = documentStock(latest.current.doc) as LabelSize & { sheet: SheetLayout };
        placement = await askSheet.current({
          stock,
          labels: plan.run.records * plan.run.copies,
          canFill: plan.rows === null,
        });
        if (!placement) return;
      }

      const now = latest.current;
      showStatus("info", renderingMessage(plan.run), { sticky: true });
      // For the printer stats, after the fact: fire-and-forget, never awaited.
      let reported = false;
      const report = (result: Parameters<typeof reportPrint>[0]["result"], printed = plan.run) => {
        if (reported || !TELEMETRY_BUILD) return;
        reported = true;
        void statsDevice(target).then((device) =>
          reportPrint({
            transport: STATS_ROUTE[target],
            device,
            doc: now.doc,
            copies: printed.copies,
            records: printed.records,
            result,
          }),
        );
      };
      let rendered = false;
      // An error while this runs is reported as during a print.
      const printDone = printStarted({
        transport: STATS_ROUTE[target],
        ...(target === "text" ? { language: "zpl" as const } : {}),
      });
      try {
        const docs =
          plan.rows === null
            ? [now.resolvedDoc]
            : plan.rows.map((row) => resolveDocument(now.doc, now.dataset.records[row]!));
        const rasters: MonoRaster[] = [];
        for (const each of docs) rasters.push(await rasterizeDocument(each));
        rendered = true;

        let result;
        let printed = plan.run;
        if (sheet && placement) {
          // Copies are consecutive per label, as a printer does them. "Fill the
          // rest of the sheet" is as many copies of the one label as fit.
          const labels = placement.fill
            ? Array.from({ length: slotsPerSheet(sheet) - placement.start }, () => rasters[0]!)
            : rasters.flatMap((raster) => Array.from({ length: now.copies }, () => raster));
          const sheets = layOutSheets(labels, sheet, placement.start).map((page) =>
            page.map(({ item, xIn, yIn }) => ({ raster: item, xIn, yIn })),
          );
          result = await printSheets({ layout: sheet, sheets });
          printed = { records: labels.length, copies: 1 };
          if (result.ok) {
            rememberStart(now.doc.sizeId, nextStart(labels.length, sheet, placement.start));
          }
        } else result = await printAll(transport, rasters, { copies: now.copies });
        report(result, printed);
        const printer =
          target === "usb"
            ? (await getGrantedDevice())?.productName
            : target === "serial"
              ? now.serialName
              : null;
        if (result.ok) {
          showStatus(
            "success",
            printedMessage(
              {
                usb: direct,
                via: target === "serial" ? "serial" : undefined,
                text: target === "text",
                printerName: printer,
              },
              printed,
            ) + (run ? skippedReport(run) : ""),
          );
          now.onPrinted?.();
        } else {
          showStatus("error", printFailed(result.message));
          if (target === "usb" && result.reason === "access-denied" && isWindows()) {
            now.onUsbBlocked?.();
          }
          if (target === "usb" && result.reason === "stale-device") now.onUsbStale?.();
        }
      } catch (err) {
        showStatus("error", printFailed(err instanceof Error ? err.message : String(err)));
        const code = rendered ? "crashed" : "render_failed";
        reportCrashed(err, target, code, now.doc, reported ? null : plan.run);
        reported = true;
      } finally {
        printDone();
      }
    } catch (err) {
      showStatus("error", printFailed(err instanceof Error ? err.message : String(err)));
      const { doc, copies } = latest.current;
      reportCrashed(err, target, "crashed", doc, { copies, records: 1 });
    }
  }, []);

  const current = useMemo(() => (pending ? planFor(pending.only) : null), [pending, planFor]);

  function answer(checked: Checked | null) {
    if (checked && dontShow) options.reminder.setEnabled(false);
    pending?.resolve(checked);
    setPending(null);
  }

  function fix(problem: LabelProblem, labelFix: LabelFix) {
    if (labelFix.kind === "clamp") dispatch({ type: "clampIntoBounds", ids: problem.ids });
    else
      for (const id of problem.ids) {
        dispatch({
          type: "update",
          id,
          patch: labelFix.kind === "shrink" ? { shrinkToFit: true } : { halftone: "dither" },
        });
      }
  }

  const dialog = pending && current && (
    <Modal
      className="confirm-dialog print-reminder print-check"
      labelledBy="print-check-title"
      onClose={() => answer(null)}
    >
      <PrintCheckBody
        plan={current.plan}
        run={current.run}
        label={current.label}
        checklist={pending.checklist ? { ...options.printGuide, route: "dialog" } : null}
        dontShow={dontShow}
        onDontShowChange={setDontShow}
        onCancel={() => answer(null)}
        onGo={() => answer(current)}
        onFix={fix}
        onSelect={(ids) => {
          answer(null);
          dispatch({ type: "selectMany", ids });
        }}
        onJumpToRow={(row) => {
          answer(null);
          options.onJumpToRow(row);
        }}
        onExportPdf={
          options.onExportPdf &&
          (() => {
            answer(null);
            options.onExportPdf?.();
          })
        }
      />
    </Modal>
  );

  return {
    print,
    dialog: (
      <>
        {dialog}
        {sheetDialog.dialog}
      </>
    ),
  };
}

function PrintCheckBody({
  plan,
  run,
  label,
  checklist,
  dontShow,
  onDontShowChange,
  onCancel,
  onGo,
  onFix,
  onSelect,
  onJumpToRow,
  onExportPdf,
}: {
  plan: PrintPlan;
  run: RunProblems | null;
  label: readonly LabelProblem[];
  checklist: PrintChecklistInput | null;
  dontShow: boolean;
  onDontShowChange: (on: boolean) => void;
  onCancel: () => void;
  onGo: () => void;
  onFix: (problem: LabelProblem, fix: LabelFix) => void;
  onSelect: (ids: readonly string[]) => void;
  onJumpToRow: (row: number) => void;
  onExportPdf?: () => void;
}) {
  const t = useT();
  const firstBlocked = run?.blockedRows[0];
  // The checklist alone, for a print nothing is wrong with (any more).
  const checklistOnly = !plan.ask && checklist !== null;
  const title = checklistOnly ? t("print.flow.checklistTitle") : plan.title;
  const go = checklistOnly ? t("print.flow.openDialog") : plan.go;
  return (
    <div className="confirm-dialog-inner">
      <h2 id="print-check-title">{title}</h2>
      {plan.detail && <p>{plan.detail}</p>}
      {run && <RunProblemsList problems={run} onJumpToRow={onJumpToRow} />}
      <LabelProblemsList problems={label} onFix={onFix} onSelect={onSelect} />
      {plan.note && <p className="hint">{plan.note}</p>}
      {checklist && go && (
        <>
          <PrintChecklist {...checklist} onExportPdf={onExportPdf} />
          <label className="check">
            <input
              type="checkbox"
              checked={dontShow}
              onChange={(event) => onDontShowChange(event.target.checked)}
            />
            {t("print.flow.dontShow")}
          </label>
        </>
      )}
      <div className="confirm-dialog-actions">
        <button type="button" onClick={onCancel}>
          {t("print.flow.cancel")}
        </button>
        {firstBlocked !== undefined && (
          <button type="button" onClick={() => onJumpToRow(firstBlocked)}>
            {t("print.flow.goToRow", { row: firstBlocked + 1 })}
          </button>
        )}
        {go && (
          <button type="button" className="primary" onClick={onGo}>
            {go}
          </button>
        )}
      </div>
    </div>
  );
}
