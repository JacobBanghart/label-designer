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

import type { ImageElement, LabelDocument } from "../core/document.ts";
import {
  createPdfElement,
  labelSizePx,
  openPdfFile,
  type ImportedPdf,
  type PdfSession,
} from "../editor/importPdf.ts";
import { nextId } from "../editor/operations.ts";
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
  ctx.showStatus("info", `Opening ${file.name}...`, { sticky: true });
  const session = await (ctx.open ?? openPdfFile)(file).catch(() => null);
  if (!session) {
    ctx.showStatus("error", `Could not read ${file.name}. Is it a PDF?`);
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
      ctx.showStatus("info", `Rendering ${file.name}...`, { sticky: true });
      const imported = await render(page);
      if (!imported) {
        ctx.showStatus(
          "error",
          session.pageCount > 1
            ? `Page ${page} of ${file.name} is blank.`
            : `${file.name} has nothing on its page to import.`,
        );
        return;
      }
      ctx.addElement(createPdfElement(ctx.doc, imported));
      const notes = [
        session.pageCount > 1 ? `imported page ${page} of ${session.pageCount}` : null,
        imported.rotated ? "turned 90° to fit the label" : null,
      ].filter(Boolean);
      if (notes.length) ctx.showStatus("info", `${file.name}: ${notes.join(", ")}.`);
      else ctx.clearStatus();
      return;
    }

    const labels: LabelDocument[] = [];
    const blank: number[] = [];
    for (const [i, page] of choice.pages.entries()) {
      ctx.showStatus("info", `Rendering page ${i + 1} of ${choice.pages.length}...`, {
        sticky: true,
      });
      const imported: ImportedPdf | null = await render(page);
      if (!imported) {
        blank.push(page);
        continue;
      }
      // The open label's stock and orientation, as a label of its own.
      const base = { ...ctx.doc, id: nextId("doc"), elements: [] };
      labels.push({
        ...base,
        name: ctx.uniqueName(`${baseName(file.name)} p${page}`),
        elements: [createPdfElement(base, imported)],
      });
    }
    if (labels.length === 0) {
      ctx.showStatus("error", `Every page of ${file.name} is blank.`);
      return;
    }
    if (!ctx.openAsLabels(labels)) {
      ctx.clearStatus();
      return;
    }
    ctx.clearStatus();
    const skipped = blank.length
      ? ` Skipped blank page${blank.length === 1 ? "" : "s"} ${blank.join(", ")}.`
      : "";
    ctx.notify({
      message: `Imported ${labels.length} pages of ${file.name} as new labels, and opened “${labels[0]!.name}”.${skipped}`,
    });
  } finally {
    await session.close();
  }
}
