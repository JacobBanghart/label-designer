/**
 * Importing a PDF: one page onto the open label, or several as labels of
 * their own.
 *
 * A multi-page PDF used to import page 1 without asking, reporting "page 1 of
 * 2" afterwards. Now the person picks the page first (see PdfPagePicker), or
 * takes every page as a separate label -- the common case for a PDF holding a
 * batch of shipping labels. Each page is cropped and turned to fit on its own.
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

/** "Shipping labels.pdf" -> "Shipping labels". */
function baseName(fileName: string): string {
  return fileName.replace(/\.pdf$/i, "").trim() || "PDF";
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

    const { widthPx, heightPx } = labelSizePx(ctx.doc);
    const render = (page: number) =>
      session.renderForLabel(page, widthPx, heightPx).catch(() => null);

    if (!choice.separate) {
      const page = choice.pages[0]!;
      ctx.showStatus("info", t("library.pdf.rendering", { file: file.name }), { sticky: true });
      const imported = await render(page);
      if (!imported) {
        ctx.showStatus(
          "error",
          session.pageCount > 1
            ? t("library.pdf.pageBlank", { page, file: file.name })
            : t("library.pdf.nothing", { file: file.name }),
        );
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
      const imported: ImportedPdf | null = await render(page);
      if (!imported) {
        blank.push(page);
        continue;
      }
      // The open label's stock and orientation, as a label of its own.
      const base = createBlankLike(ctx.doc);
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
    ctx.notify({
      message:
        t("library.pdf.importedPages", {
          count: labels.length,
          file: file.name,
          name: labels[0]!.name,
        }) + skipped,
    });
  } finally {
    await session.close();
  }
}
