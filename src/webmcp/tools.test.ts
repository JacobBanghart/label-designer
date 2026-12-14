import { describe, expect, it } from "vite-plus/test";

import orderExample from "../../examples/order-label.json?raw";
import priceTag from "../../examples/price-tag-2x1.json?raw";
import priceCsv from "../../examples/price-tags.csv?raw";
import type { BarcodeElement, TextElement } from "../core/document.ts";
import { documentGeometry } from "../core/label.ts";
import { createDocument } from "../editor/operations.ts";
import { fakeHost } from "./fakeHost.ts";
import { runTool, TOOLS, type ToolResult } from "./tools.ts";

function ok(result: ToolResult): Record<string, unknown> {
  if (!result.ok) throw new Error(`expected success, got: ${result.error}`);
  return result;
}

function refused(result: ToolResult): string {
  if (result.ok) throw new Error("expected a refusal");
  return result.error;
}

describe("the agent tools", () => {
  it("have names WebMCP accepts and a schema each, and none prints", () => {
    for (const tool of TOOLS) {
      expect(tool.name).toMatch(/^[A-Za-z0-9_.-]{1,128}$/);
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.inputSchema.type).toBe("object");
    }
    expect(TOOLS.map((tool) => tool.name).join(" ")).not.toMatch(/print/i);
    expect(TOOLS.filter((tool) => tool.readOnly).map((tool) => tool.name)).toEqual(["get_label"]);
  });

  it("refuse an unknown tool and junk input with a reason, never a throw", async () => {
    const host = fakeHost();
    expect(refused(await runTool("print", {}, host))).toMatch(/No tool/);
    expect(refused(await runTool("add_text", null, host))).toMatch(/"text" is required/);
    expect(refused(await runTool("add_text", { text: 5 }, host))).toMatch(/must be a string/);
    expect(refused(await runTool("add_text", { text: "a", x: "left" }, host))).toMatch(/number/);
    expect(host.state.history.present.elements).toHaveLength(0);
  });
});

describe("get_label", () => {
  it("describes the open label in dots, with its data and problems", async () => {
    const host = fakeHost(createDocument("2x1"));
    host.data = { names: ["sku"], records: [{ sku: "A" }, { sku: "B" }] };
    const result = ok(await runTool("get_label", {}, host));
    expect(result).toMatchObject({
      sizeId: "2x1",
      dpi: 203,
      widthPx: 406,
      heightPx: 203,
      mergeData: { columns: ["sku"], records: 2 },
      problems: [],
    });
    expect(result.label).toEqual(host.doc());
    expect(host.notices).toBe(0);
  });
});

describe("open_label", () => {
  it("opens a valid label, as an object or as text, with its CSV", async () => {
    const host = fakeHost();
    ok(await runTool("open_label", { label: JSON.parse(orderExample) }, host));
    ok(await runTool("open_label", { label: priceTag, csv: priceCsv }, host));
    expect(host.opened).toHaveLength(2);
    expect(JSON.parse(host.opened[0]!.json)).toEqual(JSON.parse(orderExample));
    expect(host.opened[1]).toEqual({ json: priceTag, csv: priceCsv });
  });

  it("refuses what Import refuses, and CSV that misses a binding, opening nothing", async () => {
    const host = fakeHost();
    expect(refused(await runTool("open_label", { label: { name: "x" } }, host))).toMatch(
      /elements/,
    );
    expect(refused(await runTool("open_label", { label: "{" }, host))).not.toBe("");
    expect(
      refused(await runTool("open_label", { label: priceTag, csv: "title,cost\na,1" }, host)),
    ).toMatch(/no column for these bindings: name, price, sku/);
    expect(host.opened).toEqual([]);
  });
});

describe("set_label_size", () => {
  it("sets a stock size and orientation as the size picker does", async () => {
    const host = fakeHost();
    const result = ok(
      await runTool("set_label_size", { sizeId: "2x1", orientation: "landscape" }, host),
    );
    expect(host.doc().sizeId).toBe("2x1");
    expect(host.doc().orientation).toBe("landscape");
    expect(result).toMatchObject({ widthPx: 203, heightPx: 406 });
    expect(host.notices).toBe(1);
  });

  it("sets a custom size in inches", async () => {
    const host = fakeHost();
    ok(await runTool("set_label_size", { customSize: { widthIn: 2.5, heightIn: 1.5 } }, host));
    expect(host.doc().sizeId).toBe("custom");
    expect(host.doc().customSize).toMatchObject({ widthIn: 2.5, heightIn: 1.5 });
  });

  it("refuses an unknown size and an impossible custom one", async () => {
    const host = fakeHost();
    expect(refused(await runTool("set_label_size", { sizeId: "9x9" }, host))).toMatch(/Unknown/);
    expect(
      refused(await runTool("set_label_size", { customSize: { widthIn: -1, heightIn: 1 } }, host)),
    ).not.toBe("");
    expect(refused(await runTool("set_label_size", {}, host))).toMatch(/Give/);
    expect(host.doc().sizeId).toBe("4x6");
  });
});

describe("add_text", () => {
  it("adds text where asked, one undo step, and tells the person", async () => {
    const host = fakeHost();
    const result = ok(
      await runTool(
        "add_text",
        {
          text: "Ship to",
          x: 40,
          y: 50,
          widthPx: 500,
          fontSizePx: 60,
          bold: true,
          align: "center",
        },
        host,
      ),
    );
    const [el] = host.doc().elements as TextElement[];
    expect(el).toMatchObject({
      kind: "text",
      text: "Ship to",
      x: 40,
      y: 50,
      widthPx: 500,
      fontSizePx: 60,
      bold: true,
      align: "center",
    });
    expect(result.id).toBe(el!.id);
    expect(host.state.history.past).toHaveLength(1);
    expect(host.notices).toBe(1);
  });

  it("places text in free space when no position is given, and keeps a binding", async () => {
    const host = fakeHost(createDocument("2x1"));
    ok(await runTool("add_text", { text: "Name", binding: "name" }, host));
    ok(await runTool("add_text", { text: "Price", binding: "price" }, host));
    const [a, b] = host.doc().elements as TextElement[];
    expect(a!.binding).toBe("name");
    expect(a!.y === b!.y && a!.x === b!.x).toBe(false);
  });

  it("refuses a font the app does not have", async () => {
    const host = fakeHost();
    expect(refused(await runTool("add_text", { text: "a", fontFamily: "Comic" }, host))).toMatch(
      /fontFamily/,
    );
  });
});

describe("add_barcode and add_qr_code", () => {
  it("adds a barcode sized for its value at a bar width that scans", async () => {
    const host = fakeHost();
    ok(await runTool("add_barcode", { symbology: "code128", value: "ORDER-1042-XYZ" }, host));
    const [el] = host.doc().elements as BarcodeElement[];
    expect(el).toMatchObject({ symbology: "code128", value: "ORDER-1042-XYZ", showText: true });
    const { widthPx } = documentGeometry(host.doc());
    expect(el!.x + el!.widthPx).toBeLessThanOrEqual(widthPx);
  });

  it("adds a QR code without text under it", async () => {
    const host = fakeHost(createDocument("2x1"));
    ok(await runTool("add_qr_code", { value: "https://example.com/item/42" }, host));
    const [el] = host.doc().elements as BarcodeElement[];
    expect(el).toMatchObject({ symbology: "qr", showText: false });
    expect(el!.widthPx).toBe(el!.heightPx);
  });

  it("refuses a bad check digit and a box too small, adding nothing", async () => {
    const host = fakeHost();
    expect(
      refused(await runTool("add_barcode", { symbology: "ean13", value: "4006381333932" }, host)),
    ).not.toBe("");
    expect(
      refused(
        await runTool(
          "add_barcode",
          { symbology: "code128", value: "A-LONG-VALUE-1234567890", widthPx: 20, heightPx: 10 },
          host,
        ),
      ),
    ).toMatch(/larger/);
    expect(refused(await runTool("add_barcode", { symbology: "upc", value: "1" }, host))).toMatch(
      /one of/,
    );
    expect(host.doc().elements).toEqual([]);
  });
});

describe("set_merge_data", () => {
  it("replaces the data from CSV and names columns no element uses, and vice versa", async () => {
    const host = fakeHost();
    ok(await runTool("add_text", { text: "x", binding: "name" }, host));
    const result = ok(await runTool("set_merge_data", { csv: "name,price\nMug,$9\n" }, host));
    expect(host.data).toEqual({
      names: ["name", "price"],
      records: [{ name: "Mug", price: "$9" }],
    });
    expect(result).toMatchObject({
      records: 1,
      columns: ["name", "price"],
      bindingsWithoutColumn: [],
      columnsNotOnLabel: ["price"],
    });
  });

  it("refuses CSV the import refuses", async () => {
    const host = fakeHost();
    expect(refused(await runTool("set_merge_data", { csv: "name,price\n" }, host))).toMatch(
      /could not be read/,
    );
    expect(host.data.records).toHaveLength(0);
  });
});

describe("export_file", () => {
  it("runs the Export menu's entry for the format", async () => {
    const host = fakeHost();
    ok(await runTool("export_file", { format: "zpl" }, host));
    ok(await runTool("export_file", { format: "png" }, host));
    expect(host.exported).toEqual(["zpl", "png"]);
  });

  it("refuses other formats, and a label whose barcode would print as nothing", async () => {
    const host = fakeHost();
    expect(refused(await runTool("export_file", { format: "exe" }, host))).toMatch(/one of/);
    ok(await runTool("add_barcode", { symbology: "code128", value: "ABC" }, host));
    const [el] = host.doc().elements;
    host.dispatch({ type: "update", id: el!.id, patch: { widthPx: 5 } });
    expect(refused(await runTool("export_file", { format: "png" }, host))).toMatch(/nothing/);
    expect(host.exported).toEqual([]);
  });
});
