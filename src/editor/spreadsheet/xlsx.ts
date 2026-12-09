/**
 * Office Open XML workbooks (.xlsx, .xlsm): each sheet's cells as the text
 * the spreadsheet shows.
 *
 * Formulas are never evaluated. A saved workbook carries each formula's last
 * result beside it, and that cached value is what is read -- the same thing
 * the user saw when they saved. Macros, external links and everything else
 * that executes are simply never opened.
 *
 * Reference: ECMA-376 Part 1, 18.2 (workbook), 18.3 (worksheet), 18.4 (shared
 * strings), 18.8 (styles).
 */

import { t } from "../../i18n/index.ts";
import { formatCell, formatGeneral, type FormatOptions } from "./numberFormat.ts";
import { SpreadsheetError, LIMITS, type RawSheet, type SheetCollector } from "./limits.ts";
import type { ZipReader } from "./unzip.ts";
import { localName, walkXml } from "./xml.ts";

/** "xl/workbook.xml" + "worksheets/sheet1.xml" -> "xl/worksheets/sheet1.xml". */
function resolvePath(base: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = base.split("/").slice(0, -1);
  for (const piece of target.split("/")) {
    if (piece === "..") parts.pop();
    else if (piece !== ".") parts.push(piece);
  }
  return parts.join("/");
}

function relsPath(part: string): string {
  const slash = part.lastIndexOf("/");
  return `${part.slice(0, slash + 1)}_rels/${part.slice(slash + 1)}.rels`;
}

async function text(zip: ZipReader, name: string, limit: number): Promise<string | null> {
  return zip.readText(name, limit);
}

async function relationships(zip: ZipReader, part: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const xml = await text(zip, relsPath(part), LIMITS.metaBytes);
  if (!xml) return map;
  walkXml(xml, (event) => {
    if (event.kind === "open" && localName(event.name) === "Relationship") {
      const { Id, Target, TargetMode } = event.attrs;
      if (Id && Target && TargetMode !== "External") map.set(Id, resolvePath(part, Target));
    }
  });
  return map;
}

/** Shared strings, in order. Phonetic guides (rPh) are not part of the text. */
function sharedStrings(xml: string): string[] {
  const strings: string[] = [];
  let current: string[] | null = null;
  let inText = false;
  let phonetic = 0;
  walkXml(xml, (event) => {
    if (event.kind === "open") {
      const name = localName(event.name);
      if (name === "si") current = [];
      else if (name === "rPh") phonetic++;
      else if (name === "t" && phonetic === 0) inText = !event.selfClosing;
    } else if (event.kind === "close") {
      const name = localName(event.name);
      if (name === "si" && current) {
        strings.push(current.join(""));
        current = null;
        if (strings.length > LIMITS.cells)
          throw new SpreadsheetError(t("data.import.fileTooManyCells"));
      } else if (name === "rPh") phonetic--;
      else if (name === "t") inText = false;
    } else if (inText && current) current.push(event.text);
  });
  return strings;
}

interface Styles {
  /** Per cell style (the `s` index): the number format id. */
  formatIds: number[];
  /** Custom format codes by id. */
  codes: Map<number, string>;
}

function styles(xml: string | null): Styles {
  const result: Styles = { formatIds: [], codes: new Map() };
  if (!xml) return result;
  let inCellXfs = false;
  walkXml(xml, (event) => {
    if (event.kind === "open") {
      const name = localName(event.name);
      if (name === "numFmt") {
        const id = Number(event.attrs.numFmtId);
        if (Number.isInteger(id) && event.attrs.formatCode !== undefined) {
          result.codes.set(id, event.attrs.formatCode);
        }
      } else if (name === "cellXfs") inCellXfs = !event.selfClosing;
      else if (name === "xf" && inCellXfs) {
        result.formatIds.push(Number(event.attrs.numFmtId ?? 0) || 0);
      }
    } else if (event.kind === "close" && localName(event.name) === "cellXfs") inCellXfs = false;
  });
  return result;
}

/** "BC12" -> 54 (zero-based column), or -1. */
function columnOf(ref: string | undefined): number {
  if (!ref) return -1;
  const letters = /^[A-Za-z]+/.exec(ref)?.[0];
  if (!letters) return -1;
  let column = 0;
  for (const ch of letters.toUpperCase()) column = column * 26 + (ch.charCodeAt(0) - 64);
  return column - 1;
}

function rowOf(ref: string | undefined): number {
  const digits = ref ? /\d+$/.exec(ref)?.[0] : undefined;
  return digits ? Number(digits) - 1 : -1;
}

function readSheet(
  xml: string,
  shared: readonly string[],
  style: Styles,
  options: FormatOptions,
  out: SheetCollector,
): void {
  let rowIndex = -1;
  let colIndex = -1;
  let cell: { type: string; styleIndex: number; value: string; inline: string[] } | null = null;
  let capture: "v" | "is" | null = null;
  let inInlineText = false;

  walkXml(xml, (event) => {
    if (event.kind === "open") {
      const name = localName(event.name);
      if (name === "row") {
        const r = Number(event.attrs.r);
        rowIndex = Number.isInteger(r) && r > 0 ? r - 1 : rowIndex + 1;
        colIndex = -1;
      } else if (name === "c") {
        const ref = event.attrs.r;
        const c = columnOf(ref);
        colIndex = c >= 0 ? c : colIndex + 1;
        const r = rowOf(ref);
        if (r >= 0) rowIndex = r;
        cell = {
          type: event.attrs.t ?? "n",
          styleIndex: Number(event.attrs.s ?? 0) || 0,
          value: "",
          inline: [],
        };
        if (event.selfClosing) cell = null;
      } else if (name === "v" && cell) capture = "v";
      else if (name === "is" && cell) capture = "is";
      else if (name === "t" && capture === "is") inInlineText = true;
    } else if (event.kind === "close") {
      const name = localName(event.name);
      if (name === "v") capture = null;
      else if (name === "is") capture = null;
      else if (name === "t") inInlineText = false;
      else if (name === "c" && cell) {
        const shown = cellText(cell, shared, style, options);
        if (shown !== "") out.set(rowIndex, colIndex, shown);
        cell = null;
      }
    } else if (cell) {
      if (capture === "v") cell.value += event.text;
      else if (capture === "is" && inInlineText) cell.inline.push(event.text);
    }
  });
}

function cellText(
  cell: { type: string; styleIndex: number; value: string; inline: string[] },
  shared: readonly string[],
  style: Styles,
  options: FormatOptions,
): string {
  switch (cell.type) {
    case "s":
      return shared[Number(cell.value)] ?? "";
    case "inlineStr":
      return cell.inline.join("");
    case "str":
    case "e":
      return cell.value;
    case "b":
      return cell.value.trim() === "1" ? "TRUE" : cell.value.trim() === "0" ? "FALSE" : "";
    case "d":
      // ISO 8601 date cells (strict OOXML): shown as stored, date part first.
      return cell.value.replace(/T00:00:00(\.0+)?Z?$/, "");
    default: {
      if (cell.value.trim() === "") return "";
      const value = Number(cell.value);
      if (!Number.isFinite(value)) return cell.value;
      const formatId = style.formatIds[cell.styleIndex] ?? 0;
      try {
        return formatCell(value, formatId, style.codes.get(formatId), options);
      } catch {
        return formatGeneral(value);
      }
    }
  }
}

/** Every visible worksheet of an .xlsx, as raw rows of shown text. */
export async function readXlsx(
  zip: ZipReader,
  options: { locale?: string },
  collector: () => SheetCollector,
): Promise<RawSheet[]> {
  const root = await relationships(zip, "");
  const workbookPath =
    [...root.values()].find((target) => /workbook\.xml$/i.test(target)) ?? "xl/workbook.xml";
  const workbook = await text(zip, workbookPath, LIMITS.metaBytes);
  if (!workbook) throw new SpreadsheetError(t("data.import.notXlsx"));

  const sheets: { name: string; rid: string }[] = [];
  let date1904 = false;
  walkXml(workbook, (event) => {
    if (event.kind !== "open") return;
    const name = localName(event.name);
    if (name === "workbookPr") {
      date1904 = event.attrs.date1904 === "1" || event.attrs.date1904 === "true";
    } else if (name === "sheet") {
      const rid =
        event.attrs["r:id"] ?? Object.entries(event.attrs).find(([k]) => k.endsWith(":id"))?.[1];
      const state = event.attrs.state;
      if (rid && state !== "hidden" && state !== "veryHidden") {
        sheets.push({ name: event.attrs.name ?? `Sheet ${sheets.length + 1}`, rid });
      }
    }
  });

  const rels = await relationships(zip, workbookPath);
  const sharedPath =
    [...rels.values()].find((target) => /sharedStrings\.xml$/i.test(target)) ??
    resolvePath(workbookPath, "sharedStrings.xml");
  const stylesPath =
    [...rels.values()].find((target) => /styles\.xml$/i.test(target)) ??
    resolvePath(workbookPath, "styles.xml");
  const sharedXml = await text(zip, sharedPath, LIMITS.partBytes);
  const shared = sharedXml ? sharedStrings(sharedXml) : [];
  const style = styles(await text(zip, stylesPath, LIMITS.metaBytes));
  const format: FormatOptions = { date1904, locale: options.locale };

  const result: RawSheet[] = [];
  for (const sheet of sheets) {
    const path = rels.get(sheet.rid);
    // A chart sheet or dialog sheet has no cells; skip anything not a worksheet.
    if (!path || !/worksheets\//i.test(path)) continue;
    const xml = await text(zip, path, LIMITS.partBytes);
    if (!xml) continue;
    const out = collector();
    readSheet(xml, shared, style, format, out);
    result.push({ name: sheet.name, rows: out.rows() });
  }
  return result;
}
