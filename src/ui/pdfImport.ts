/**
 * Importing a PDF: one page onto the open label, or several as labels of
 * their own.
 *
 * A multi-page PDF used to import page 1 without asking, reporting "page 1 of
 * 2" afterwards. Now the person picks the page first (see PdfPagePicker), or
 * takes every page as a separate label -- the common case for a PDF holding a
 * batch of shipping labels. Each page is cropped and turned to fit on its own.
 *
 * With `ownSize`, the PDF decides the label instead of being fitted to the
 * open one: each page gets a label of its own size (editor/pdfLabelSize.ts).
 *
 * Free of React and of the DOM (the file opener is injected), so the flow is
 * tested with a fake PDF.
 */

import { t } from "../i18n/index.ts";
import type { ImageElement, LabelDocument } from "../core/document.ts";
import {
  createPdfElement,
  labelSizePx,
  openPdfFile,
  type ImportedPdf,
  type PdfSession,
} from "../editor/importPdf.ts";
import { labelSizeForPdfPage } from "../editor/pdfLabelSize.ts";
import { documentStock, sizeName } from "../core/label.ts";
import { createBlankLike } from "../editor/operations.ts";
import type { ShowStatus } from "./status.ts";
import type { ToastOptions } from "./Toast.tsx";

/** What the page picker returns. */
export interface PageChoice {
  /** Pages to import, from 1. */
  pages: readonly number[];
  /** Each page as a new label, rather than one page onto the open label. */
  separate: boolean;
}

export interface PdfImportContext {
  doc: LabelDocument;
  /**
   * Give each page a label of the size it was made for, rather than fitting
   * it to the open one. `blank`: the open label is untouched, so a page of
   * that same size goes on it.
   */
  ownSize?: { blank: boolean; printerDpi: number };
  /** Ask which page; null when cancelled. Only asked for a multi-page file. */
  pick: (session: PdfSession, fileName: string) => Promise<PageChoice | null>;
  addElement: (element: ImageElement) => void;
  /** Save new labels and open the first; false if they could not be saved. */
  openAsLabels: (docs: readonly LabelDocument[]) => boolean;
  /** `base`, or a variant of it no label is using. */
  uniqueName: (base: string) => string;
  showStatus: ShowStatus;
  clearStatus: () => void;
  notify: (options: ToastOptions) => void;
  open?: (file: File) => Promise<PdfSession | null>;
}

/** Two sentences, and worth reading before printing. */
const SIZED_NOTE_MS = 10_000;

/** "Shipping labels.pdf" -> "Shipping labels". */
function baseName(fileName: string): string {
  return fileName.replace(/\.pdf$/i, "").trim() || "PDF";
}

/** Whether two labels are the same stock, the same way round, for the same printer. */
function sameLabel(a: LabelDocument, b: LabelDocument): boolean {
  const key = ({ sizeId, customSize, orientation, dpi }: LabelDocument) =>
    JSON.stringify([sizeId, customSize ?? null, orientation, dpi]);
  return key(a) === key(b);
}

export async function importPdfFile(file: File, ctx: PdfImportContext): Promise<void> {
  ctx.showStatus("info", t("library.pdf.opening", { file: file.name }), { sticky: true });
  const session = await (ctx.open ?? openPdfFile)(file).catch(() => null);
  if (!session) {
    ctx.showStatus("error", t("library.pdf.unreadable", { file: file.name }));
    return;
  }
  try {
    let choice: PageChoice = { pages: [1], separate: false };
    if (session.pageCount > 1) {
      ctx.clearStatus();
      const picked = await ctx.pick(session, file.name);
      if (!picked || picked.pages.length === 0) return;
      choice = picked;
    }

    /** The label a page goes on, blank, and the page rendered for it; null for a blank page. */
    const render = async (
      page: number,
    ): Promise<{ label: LabelDocument; imported: ImportedPdf } | null> => {
      let label = ctx.doc;
      let wholePage = false;
      if (ctx.ownSize) {
        const measured = await session.measure(page).catch(() => null);
        if (!measured) return null;
        const choice = labelSizeForPdfPage(measured, ctx.doc);
        wholePage = choice.wholePage;
        const own = createBlankLike({ ...choice.size, dpi: ctx.ownSize.printerDpi });
        if (!ctx.ownSize.blank || !sameLabel(own, ctx.doc)) label = own;
      }
      const { widthPx, heightPx } = labelSizePx(label);
      const imported = await session
        .renderForLabel(page, widthPx, heightPx, wholePage)
        .catch(() => null);
      return imported && { label, imported };
    };
    /** Say what size was chosen, unless it is the usual one: the printer may hold another. */
    const sizedNote = (label: LabelDocument) =>
      ctx.ownSize && label.sizeId !== "4x6"
        ? t("library.pdf.sized", { size: sizeName(documentStock(label), label.orientation) })
        : null;

    if (!choice.separate) {
      const page = choice.pages[0]!;
      ctx.showStatus("info", t("library.pdf.rendering", { file: file.name }), { sticky: true });
      const rendered = await render(page);
      if (!rendered) {
        ctx.showStatus(
          "error",
          session.pageCount > 1
            ? t("library.pdf.pageBlank", { page, file: file.name })
            : t("library.pdf.nothing", { file: file.name }),
        );
        return;
      }
      const { label, imported } = rendered;
      if (label !== ctx.doc) {
        const name = ctx.uniqueName(baseName(file.name));
        ctx.clearStatus();
        const opened = ctx.openAsLabels([
          { ...label, name, elements: [createPdfElement(label, imported)] },
        ]);
        const note = opened && sizedNote(label);
        if (note) ctx.notify({ message: note, durationMs: SIZED_NOTE_MS });
        return;
      }
      ctx.addElement(createPdfElement(ctx.doc, imported));
      const notes = [
        session.pageCount > 1
          ? t("library.pdf.importedPage", { page, total: session.pageCount })
          : null,
        imported.rotated ? t("library.pdf.rotated") : null,
      ].filter(Boolean);
      if (notes.length) {
        ctx.showStatus(
          "info",
          t("library.pdf.notes", {
            file: file.name,
            notes: notes.join(t("library.listSeparator")),
          }),
        );
      } else ctx.clearStatus();
      return;
    }

    const labels: LabelDocument[] = [];
    const blank: number[] = [];
    for (const [i, page] of choice.pages.entries()) {
      ctx.showStatus(
        "info",
        t("library.pdf.renderingPage", { n: i + 1, total: choice.pages.length }),
        {
          sticky: true,
        },
      );
      const rendered = await render(page);
      if (!rendered) {
        blank.push(page);
        continue;
      }
      const { label, imported } = rendered;
      // The same stock and orientation, as a label of its own.
      const base = createBlankLike(label);
      labels.push({
        ...base,
        name: ctx.uniqueName(t("library.pdf.pageName", { name: baseName(file.name), page })),
        elements: [createPdfElement(base, imported)],
      });
    }
    if (labels.length === 0) {
      ctx.showStatus("error", t("library.pdf.allBlank", { file: file.name }));
      return;
    }
    if (!ctx.openAsLabels(labels)) {
      ctx.clearStatus();
      return;
    }
    ctx.clearStatus();
    const skipped = blank.length
      ? ` ${t("library.pdf.skippedBlank", { count: blank.length, pages: blank.join(", ") })}`
      : "";
    const note = sizedNote(labels[0]!);
    ctx.notify({
      message:
        t("library.pdf.importedPages", {
          count: labels.length,
          file: file.name,
          name: labels[0]!.name,
        }) +
        skipped +
        (note ? ` ${note}` : ""),
    });
  } finally {
    await session.close();
  }
}
