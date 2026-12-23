import { describe, expect, it, vi } from "vite-plus/test";

import type { ImportedPdf, PdfSession } from "../editor/importPdf.ts";
import { createDocument } from "../editor/operations.ts";
import { importPdfFile, type PdfImportContext } from "./pdfImport.ts";

const file = new File([new Uint8Array([1])], "Labels.pdf", { type: "application/pdf" });

function fakeSession(
  pageCount: number,
  blank: number[] = [],
  page = { widthIn: 4, heightIn: 6 },
): PdfSession & { closed: boolean } {
  const session = {
    pageCount,
    closed: false,
    renderForLabel: async (pageNumber: number): Promise<ImportedPdf | null> =>
      blank.includes(pageNumber)
        ? null
        : {
            src: `data:image/png;base64,page${pageNumber}`,
            widthPx: 400,
            heightPx: 600,
            pageCount,
            pageNumber,
            rotated: false,
          },
    measure: async (pageNumber: number) =>
      blank.includes(pageNumber) ? null : { page, print: { widthIn: 1, heightIn: 0.5 } },
    thumbnail: async () => null,
    close: async () => {
      session.closed = true;
    },
  };
  return session;
}

function context(
  session: PdfSession,
  options: { pick?: PdfImportContext["pick"]; open?: PdfImportContext["open"] } = {},
) {
  return {
    doc: createDocument("4x6", "portrait"),
    pick: vi.fn<PdfImportContext["pick"]>(
      options.pick ?? (async () => ({ pages: [2], separate: false })),
    ),
    addElement: vi.fn<PdfImportContext["addElement"]>(),
    openAsLabels: vi.fn<PdfImportContext["openAsLabels"]>(() => true),
    uniqueName: (base: string) => base,
    showStatus: vi.fn<PdfImportContext["showStatus"]>(),
    clearStatus: vi.fn<PdfImportContext["clearStatus"]>(),
    notify: vi.fn<PdfImportContext["notify"]>(),
    open: options.open ?? (async () => session),
  };
}

describe("importPdfFile", () => {
  it("imports a one-page PDF without asking", async () => {
    const session = fakeSession(1);
    const ctx = context(session);
    await importPdfFile(file, ctx);
    expect(ctx.pick).not.toHaveBeenCalled();
    expect(ctx.addElement).toHaveBeenCalledOnce();
    expect(session.closed).toBe(true);
  });

  // It used to take page 1 silently and say "page 1 of 2" afterwards.
  it("asks which page of a multi-page PDF, and imports that one", async () => {
    const session = fakeSession(3);
    const ctx = context(session);
    await importPdfFile(file, ctx);
    expect(ctx.pick).toHaveBeenCalledWith(session, "Labels.pdf");
    expect(ctx.addElement.mock.calls[0]![0].src).toBe("data:image/png;base64,page2");
    expect(ctx.showStatus).toHaveBeenLastCalledWith("info", "Labels.pdf: imported page 2 of 3.");
  });

  it("imports nothing when the picker is cancelled", async () => {
    const session = fakeSession(2);
    const ctx = context(session, { pick: async () => null });
    await importPdfFile(file, ctx);
    expect(ctx.addElement).not.toHaveBeenCalled();
    expect(ctx.openAsLabels).not.toHaveBeenCalled();
    expect(session.closed).toBe(true);
  });

  it("makes every page a label of its own, skipping blank ones", async () => {
    const session = fakeSession(3, [2]);
    const ctx = context(session, {
      pick: async () => ({ pages: [1, 2, 3], separate: true }),
    });
    await importPdfFile(file, ctx);
    const docs = ctx.openAsLabels.mock.calls[0]![0];
    expect(docs.map((d) => d.name)).toEqual(["Labels p1", "Labels p3"]);
    expect(new Set(docs.map((d) => d.id)).size).toBe(2);
    expect(docs.every((d) => d.elements.length === 1 && d.sizeId === "4x6")).toBe(true);
    expect(ctx.addElement).not.toHaveBeenCalled();
    expect(ctx.notify.mock.calls[0]![0].message).toMatch(/Imported 2 pages.*Skipped blank page 2/);
  });

  it("reports a file that will not open", async () => {
    const ctx = context(fakeSession(1), { open: async () => null });
    await importPdfFile(file, ctx);
    expect(ctx.showStatus).toHaveBeenLastCalledWith(
      "error",
      "Could not read Labels.pdf. Is it a PDF?",
    );
  });

  describe("with ownSize", () => {
    const small = { widthIn: 2, heightIn: 1 };

    it("makes a label the PDF's size, named after it, and says so", async () => {
      const ctx = {
        ...context(fakeSession(1, [], small)),
        ownSize: { blank: true, printerDpi: 300 },
      };
      await importPdfFile(file, ctx);
      expect(ctx.addElement).not.toHaveBeenCalled();
      const [label] = ctx.openAsLabels.mock.calls[0]![0];
      expect(label).toMatchObject({ name: "Labels", sizeId: "2x1", dpi: 300 });
      expect(label!.elements).toHaveLength(1);
      expect(ctx.notify.mock.calls[0]![0].message).toContain('2" x 1"');
    });

    it("uses the open label when it is blank and the right size", async () => {
      const ctx = { ...context(fakeSession(1)), ownSize: { blank: true, printerDpi: 203 } };
      await importPdfFile(file, ctx);
      expect(ctx.addElement).toHaveBeenCalledOnce();
      expect(ctx.openAsLabels).not.toHaveBeenCalled();
    });

    it("never uses an open label with something on it", async () => {
      const ctx = { ...context(fakeSession(1)), ownSize: { blank: false, printerDpi: 203 } };
      await importPdfFile(file, ctx);
      expect(ctx.addElement).not.toHaveBeenCalled();
      expect(ctx.openAsLabels.mock.calls[0]![0]).toMatchObject([{ sizeId: "4x6" }]);
      expect(ctx.notify).not.toHaveBeenCalled();
    });

    it("sizes every page of a batch", async () => {
      const ctx = {
        ...context(fakeSession(3, [2], small), {
          pick: async () => ({ pages: [1, 2, 3], separate: true }),
        }),
        ownSize: { blank: true, printerDpi: 203 },
      };
      await importPdfFile(file, ctx);
      expect(ctx.openAsLabels.mock.calls[0]![0].map((d) => d.sizeId)).toEqual(["2x1", "2x1"]);
    });

    it("reports a blank page without making a label", async () => {
      const ctx = { ...context(fakeSession(1, [1])), ownSize: { blank: false, printerDpi: 203 } };
      await importPdfFile(file, ctx);
      expect(ctx.openAsLabels).not.toHaveBeenCalled();
      expect(ctx.showStatus.mock.lastCall![0]).toBe("error");
    });
  });
});
