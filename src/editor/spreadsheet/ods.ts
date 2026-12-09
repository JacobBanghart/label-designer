/**
 * OpenDocument spreadsheets (.ods, from LibreOffice, Google Sheets, Numbers):
 * each table's cells as the text the spreadsheet shows.
 *
 * Simpler than .xlsx on the one point that matters: every cell stores the
 * text it displays (<text:p>) beside its typed value, so dates and numbers
 * come through exactly as formatted with no format engine. Formulas are not
 * evaluated; the stored display text is their last result.
 *
 * Repeated rows and columns are how the format compresses blank space -- a
 * sheet commonly ends in one row "repeated" a million times -- so blanks only
 * advance the position and are never expanded.
 *
 * Reference: OASIS OpenDocument 1.3, part 3, 9.1 (tables) and 19.385 / 19.670
 * (office:value-type, table:number-*-repeated).
 */

import { t } from "../../i18n/index.ts";
import { LIMITS, SpreadsheetError, type RawSheet, type SheetCollector } from "./limits.ts";
import type { ZipReader } from "./unzip.ts";
import { walkXml } from "./xml.ts";

export const ODS_MIME = "application/vnd.oasis.opendocument.spreadsheet";

function repeat(value: string | undefined): number {
  const n = Number(value ?? 1);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export async function readOds(
  zip: ZipReader,
  collector: () => SheetCollector,
): Promise<RawSheet[]> {
  const mime = (await zip.readText("mimetype", 1024))?.trim();
  if (mime !== undefined && mime !== ODS_MIME) {
    throw new SpreadsheetError(t("data.import.odsNotSpreadsheet"));
  }
  const xml = await zip.readText("content.xml", LIMITS.partBytes);
  if (!xml) throw new SpreadsheetError(t("data.import.notOds"));

  const sheets: RawSheet[] = [];
  let sheet: { name: string; out: SheetCollector } | null = null;
  let depth = 0; // nested tables (sub-tables) are skipped
  let row = -1;
  let rowRepeat = 1;
  let column = 0;
  let cell: { repeat: number; paragraphs: string[][] } | null = null;
  let paragraph: string[] | null = null;
  let annotation = 0;

  walkXml(xml, (event) => {
    if (event.kind === "open") {
      const { name, attrs } = event;
      if (name === "table:table") {
        depth++;
        if (depth === 1) {
          sheet = { name: attrs["table:name"] ?? `Sheet ${sheets.length + 1}`, out: collector() };
          row = -1;
        }
        return;
      }
      if (depth !== 1 || !sheet) return;
      if (name === "office:annotation") annotation++;
      else if (annotation > 0) return;
      else if (name === "table:table-row") {
        row++;
        rowRepeat = repeat(attrs["table:number-rows-repeated"]);
        column = 0;
      } else if (name === "table:table-cell" || name === "table:covered-table-cell") {
        // A self-closing cell still gets its close event, which advances the column.
        cell = { repeat: repeat(attrs["table:number-columns-repeated"]), paragraphs: [] };
      } else if (name === "text:p" || name === "text:h") {
        if (cell) paragraph = [];
      } else if (paragraph) {
        if (name === "text:s") paragraph.push(" ".repeat(Math.min(repeat(attrs["text:c"]), 1000)));
        else if (name === "text:tab") paragraph.push("\t");
        else if (name === "text:line-break") paragraph.push("\n");
      }
    } else if (event.kind === "close") {
      const { name } = event;
      if (name === "table:table") {
        if (depth === 1 && sheet) {
          sheets.push({ name: sheet.name, rows: sheet.out.rows() });
          sheet = null;
        }
        depth--;
        return;
      }
      if (depth !== 1 || !sheet) return;
      if (name === "office:annotation") annotation--;
      else if (annotation > 0) return;
      else if (name === "text:p" || name === "text:h") {
        if (cell && paragraph) cell.paragraphs.push(paragraph);
        paragraph = null;
      } else if (name === "table:table-cell" || name === "table:covered-table-cell") {
        if (!cell) return;
        const shown = cell.paragraphs.map((p) => p.join("")).join("\n");
        if (shown !== "") {
          // A non-blank cell repeated across rows and columns is written out,
          // within the limits; the collector refuses past them.
          for (let r = 0; r < rowRepeat; r++) {
            for (let c = 0; c < cell.repeat; c++) sheet.out.set(row + r, column + c, shown);
          }
        }
        column += cell.repeat;
        cell = null;
      } else if (name === "table:table-row") {
        row += rowRepeat - 1;
        rowRepeat = 1;
      }
    } else if (paragraph && annotation === 0) paragraph.push(event.text);
  });
  return sheets;
}
