import { describe, expect, it } from "vite-plus/test";
import { createCanvas } from "@napi-rs/canvas";

import { isBarcodeElement, type LabelDocument } from "../core/document.ts";
import { layoutBarcode } from "../core/barcode/index.ts";
import type { CanvasFactory, CanvasLike } from "../core/canvas.ts";
import { resolveDocument } from "../core/merge.ts";
import { rasterizeDocument } from "../raster/index.ts";
import { migrate } from "../storage/local.ts";
import { outOfBoundsIds } from "./bounds.ts";
import { createDocument } from "./operations.ts";
import { applyTemplate, TEMPLATES } from "./templates.ts";

const nodeCanvas: CanvasFactory = (width, height) =>
  createCanvas(width, height) as unknown as CanvasLike;

/** Count black pixels in a packed 1bpp raster. */
function inked(raster: { bits: Uint8Array }): number {
  let count = 0;
  for (const byte of raster.bits) {
    for (let bit = 0; bit < 8; bit++) count += (byte >> bit) & 1;
  }
  return count;
}

describe("templates", () => {
  it("offers the shipping, product and badge templates", () => {
    expect(TEMPLATES.map((t) => t.id)).toEqual(["shipping", "product", "badge"]);
  });

  for (const template of TEMPLATES) {
    describe(template.name, () => {
      const doc = template.build();

      it("is a valid document that survives a save and load", () => {
        expect(migrate(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
        expect(doc.elements.length).toBeGreaterThan(0);
        expect(new Set(doc.elements.map((el) => el.id)).size).toBe(doc.elements.length);
      });

      it("keeps every element on the label", () => {
        expect(outOfBoundsIds(doc)).toEqual([]);
      });

      it("has barcodes that encode at their size", () => {
        for (const el of doc.elements.filter(isBarcodeElement)) {
          const result = layoutBarcode(
            { symbology: el.symbology, value: el.value, ecc: el.ecc },
            { widthPx: el.widthPx, heightPx: el.heightPx },
          );
          expect(result.ok, `${el.symbology} ${el.value}`).toBe(true);
        }
      });

      it("renders through the rasterizer", async () => {
        const raster = await rasterizeDocument(doc, { createCanvas: nodeCanvas });
        expect(inked(raster)).toBeGreaterThan(500);
      });

      it("binds only the variables it declares", () => {
        const bound = doc.elements.flatMap((el) =>
          "binding" in el && el.binding ? [el.binding] : [],
        );
        expect(bound).toEqual([...template.variables]);
      });

      it("builds fresh ids each time", () => {
        const again = template.build();
        expect(again.elements.map((el) => el.id)).not.toEqual(doc.elements.map((el) => el.id));
      });
    });
  }

  it("fills the badge's variables from a record", () => {
    const badge = TEMPLATES.find((t) => t.id === "badge")!.build();
    const resolved: LabelDocument = resolveDocument(badge, { name: "Grace", company: "Navy" });
    const texts = resolved.elements.flatMap((el) => (el.kind === "text" ? [el.text] : []));
    expect(texts).toContain("Grace");
    expect(texts).toContain("Navy");
  });

  it("shrinks a long badge name to fit rather than cutting it off", () => {
    const badge = TEMPLATES.find((t) => t.id === "badge")!.build();
    const name = badge.elements.find((el) => el.kind === "text" && el.binding === "name");
    expect(name && name.kind === "text" && name.shrinkToFit).toBe(true);
  });
});

describe("applyTemplate", () => {
  const shipping = TEMPLATES[0]!;

  it("keeps the label's identity and takes the template's size", () => {
    const current = { ...createDocument("2x1"), name: "Untitled label 3" };
    const applied = applyTemplate(current, shipping);
    expect(applied.id).toBe(current.id);
    expect(applied.sizeId).toBe("4x6");
    expect(applied.name).toBe("Shipping label");
  });

  it("keeps a name the user chose", () => {
    const current = { ...createDocument(), name: "Spring sale" };
    expect(applyTemplate(current, shipping).name).toBe("Spring sale");
  });
});
