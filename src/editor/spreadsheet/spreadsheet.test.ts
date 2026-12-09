import { describe, expect, it } from "vite-plus/test";

import { buildZip } from "../../core/zip.ts";
import { LIMITS, readSpreadsheet } from "./index.ts";
import { deflatedZip } from "./testZip.ts";

const enc = new TextEncoder();
const stored = (files: Record<string, string>) =>
  buildZip(Object.entries(files).map(([name, text]) => ({ name, data: enc.encode(text) })));

// Real files: products.xlsx written by openpyxl, then opened and saved by
// LibreOffice Calc as products.ods and products-libreoffice.xlsx.
const fixtures = import.meta.glob<string>("./fixtures/*", {
  query: "?inline",
  import: "default",
  eager: true,
});

function fixture(name: string): Uint8Array {
  const url = fixtures[`./fixtures/${name}`];
  if (!url) throw new Error(`no fixture ${name}`);
  const binary = atob(url.slice(url.indexOf(",") + 1));
  return Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
}

const NS =
  'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function xlsx(sheetXml: string, extra: Record<string, string> = {}, workbookPr = "") {
  return {
    "[Content_Types].xml": "<Types/>",
    "_rels/.rels":
      '<Relationships><Relationship Id="rId1" Type="officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": `<workbook ${NS}>${workbookPr}<sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels":
      '<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rId3" Type="styles" Target="/xl/styles.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": `<worksheet ${NS}><sheetData>${sheetXml}</sheetData></worksheet>`,
    ...extra,
  };
}

async function rows(bytes: Uint8Array, sheet = 0) {
  const result = await readSpreadsheet(bytes, { locale: "en-US" });
  if (!result.ok) throw new Error(result.error);
  return result.sheets[sheet]!.rows;
}

describe("readSpreadsheet: .xlsx", () => {
  it("reads a workbook written by openpyxl, cells as formatted", async () => {
    const result = await readSpreadsheet(fixture("products.xlsx"), { locale: "en-US" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // The hidden sheet is not offered.
    expect(result.sheets.map((s) => s.name)).toEqual(["Products", "Notes"]);
    expect(result.sheets[0]!.rows).toEqual([
      ["SKU", "Name", "Price", "Added", "ZIP", "Qty", "Share", "Time"],
      ["A-001", "Blue mug", "$12.50", "01/15/2025", "02134", "1,200", "13%", "2:05 PM"],
      ["A-002", "Red bowl, large", "$8.00", "12/31/2024", "90210", "3", "100%", "9:00 AM"],
      ["A-003", "Café crème", "$1,234.57", "07/04/1999", "00501", "0", "50%", "12:00 AM"],
    ]);
  });

  it("reads shared, inline, rich, boolean, error and formula cells, never evaluating", async () => {
    const bytes = stored(
      xlsx(
        `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Inline</t></is></c></row>` +
          // Formula cells: the cached value is read; the formula never runs.
          `<row r="3"><c r="A3"><f>1+1</f><v>2</v></c><c r="B3" t="b"><v>1</v></c><c r="C3" t="e"><v>#N/A</v></c><c r="E3" t="str"><f>"x"&amp;"y"</f><v>xy</v></c></row>`,
        {
          "xl/sharedStrings.xml": `<sst ${NS}><si><t>Name</t></si><si><r><t>Ri</t></r><r><rPr><b/></rPr><t xml:space="preserve">ch </t></r><rPh><t>PHONETIC</t></rPh></si></sst>`,
        },
      ),
    );
    expect(await rows(bytes)).toEqual([
      ["Name", "Rich ", "Inline"],
      ["2", "TRUE", "#N/A", "", "xy"],
    ]);
  });

  it("honours the 1904 date system and custom formats", async () => {
    const bytes = stored(
      xlsx(
        `<row r="1"><c r="A1" s="1"><v>0</v></c></row>`,
        {
          "xl/styles.xml": `<styleSheet ${NS}><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>`,
        },
        '<workbookPr date1904="1"/>',
      ),
    );
    expect(await rows(bytes)).toEqual([["1904-01-01"]]);
  });

  it("reads deflated entries", async () => {
    const bytes = await deflatedZip(
      xlsx(`<row r="1"><c r="B1" t="inlineStr"><is><t>deflated</t></is></c></row>`),
    );
    expect(await rows(bytes)).toEqual([["", "deflated"]]);
  });
});

describe("readSpreadsheet: .ods", () => {
  const ods = (body: string) =>
    stored({
      mimetype: "application/vnd.oasis.opendocument.spreadsheet",
      "content.xml": `<office:document-content xmlns:office="o" xmlns:table="t" xmlns:text="x"><office:body><office:spreadsheet>${body}</office:spreadsheet></office:body></office:document-content>`,
    });

  it("reads shown text, repeats, spaces and line breaks, but not comments", async () => {
    const bytes = ods(
      `<table:table table:name="Bins">` +
        `<table:table-row><table:table-cell office:value-type="string"><text:p>Bin</text:p></table:table-cell><table:table-cell table:number-columns-repeated="2"/><table:table-cell><text:p>Date</text:p></table:table-cell></table:table-row>` +
        `<table:table-row table:number-rows-repeated="2"><table:table-cell table:number-columns-repeated="3"/></table:table-row>` +
        `<table:table-row><table:table-cell office:value-type="float" office:value="7"><office:annotation><text:p>a comment</text:p></office:annotation><text:p>A<text:s text:c="2"/>7</text:p><text:p>line 2</text:p></table:table-cell><table:covered-table-cell/><table:table-cell table:number-columns-repeated="2" office:value-type="date" office:date-value="2025-01-15"><text:p>01/15/25</text:p></table:table-cell></table:table-row>` +
        `<table:table-row table:number-rows-repeated="1048570"><table:table-cell table:number-columns-repeated="1024"/></table:table-row>` +
        `</table:table><table:table table:name="Empty"/>`,
    );
    const result = await readSpreadsheet(bytes);
    expect(result.ok && result.sheets.map((s) => s.name)).toEqual(["Bins", "Empty"]);
    expect(await rows(bytes)).toEqual([
      ["Bin", "", "", "Date"],
      ["A  7\nline 2", "", "01/15/25", "01/15/25"],
    ]);
  });

  it("reads an .xlsx LibreOffice saved", async () => {
    expect((await rows(fixture("products-libreoffice.xlsx"))).slice(0, 4)).toEqual([
      ["SKU", "Name", "Price", "Added", "ZIP", "Qty", "Share", "Time"],
      ["A-001", "Blue mug", "$12.50", "01/15/2025", "02134", "1,200", "13%", "2:05 PM"],
      ["A-002", "Red bowl, large", "$8.00", "12/31/2024", "90210", "3", "100%", "9:00 AM"],
      ["A-003", "Café crème", "$1,234.57", "07/04/1999", "00501", "0", "50%", "12:00 AM"],
    ]);
  });

  it("reads a spreadsheet LibreOffice saved", async () => {
    const result = await readSpreadsheet(fixture("products.ods"));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.sheets[0]!.rows.slice(0, 2)).toEqual([
      ["SKU", "Name", "Price", "Added", "ZIP", "Qty", "Share", "Time"],
      ["A-001", "Blue mug", "$12.50", "01/15/2025", "02134", "1,200", "13%", "2:05 PM"],
    ]);
  });
});

describe("readSpreadsheet: untrusted input", () => {
  it("refuses what it can't read, with a reason", async () => {
    const xls = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]);
    expect(await readSpreadsheet(xls)).toMatchObject({ ok: false, error: /\.xls/ });
    expect(await readSpreadsheet(enc.encode("a,b\n1,2"))).toMatchObject({ ok: false });
    expect(await readSpreadsheet(enc.encode("PK garbage"))).toMatchObject({
      ok: false,
      error: /damaged/,
    });
    expect(await readSpreadsheet(new Uint8Array(LIMITS.fileBytes + 1))).toMatchObject({
      ok: false,
      error: /larger/,
    });
  });

  it("stops a zip bomb at the decompressed-size limit", async () => {
    const huge = new Uint8Array(LIMITS.partBytes + 1024);
    const bytes = await deflatedZip({
      ...xlsx(""),
      "xl/worksheets/sheet1.xml": huge,
    });
    expect(bytes.length).toBeLessThan(200_000);
    expect(await readSpreadsheet(bytes)).toMatchObject({ ok: false, error: /too large/ });
  });

  it("refuses DTDs, so no entity expansion", async () => {
    const bytes = stored({
      ...xlsx(""),
      "xl/workbook.xml": '<!DOCTYPE x [<!ENTITY a "aaaa">]><workbook/>',
    });
    expect(await readSpreadsheet(bytes)).toMatchObject({ ok: false, error: /damaged/ });
  });

  it("refuses a sheet past the row limit rather than cutting it short", async () => {
    const body = Array.from(
      { length: LIMITS.rows + 1 },
      (_, i) => `<row r="${i + 1}"><c t="inlineStr"><is><t>x</t></is></c></row>`,
    ).join("");
    expect(await readSpreadsheet(stored(xlsx(body)))).toMatchObject({ ok: false, error: /rows/ });
  });
});
