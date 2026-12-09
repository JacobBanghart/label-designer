/**
 * Reading a spreadsheet (.xlsx or .ods) into sheets of shown text.
 *
 * Loaded on demand (see mergeData.ts): nobody importing a CSV, or no data at
 * all, pays for it.
 *
 * Written here rather than taken from a package, as the CSV parser, zip writer
 * and barcode encoders are: the npm `xlsx` package is frozen at a version with
 * known CVEs, its maintained builds are not on the registry, and the other
 * readers either skip .ods, return raw serial numbers instead of what the
 * sheet shows, or pull in a stack of dependencies. Reading cells as shown is a
 * bounded job: unzip (with the platform's inflater), walk a little XML, apply
 * number formats.
 */

import { LIMITS, SpreadsheetError, sheetCollector, type RawSheet } from "./limits.ts";
import { readOds } from "./ods.ts";
import { openZip, ZipError } from "./unzip.ts";
import { XmlError } from "./xml.ts";
import { readXlsx } from "./xlsx.ts";

export { LIMITS, SpreadsheetError, type RawSheet };

export interface ReadOptions {
  /** For the locale-dependent short date format; the browser's language. */
  locale?: string;
}

export type SpreadsheetResult = { ok: true; sheets: RawSheet[] } | { ok: false; error: string };

/** Every visible sheet of an .xlsx or .ods file, cells as the spreadsheet shows them. */
export async function readSpreadsheet(
  bytes: Uint8Array,
  options: ReadOptions = {},
): Promise<SpreadsheetResult> {
  if (bytes.length > LIMITS.fileBytes) {
    return {
      ok: false,
      error: `The file is larger than ${LIMITS.fileBytes / 1024 / 1024} MB.`,
    };
  }
  // Old binary Excel (.xls) is an OLE2 compound file, not a zip.
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    return {
      ok: false,
      error: "Old .xls files can't be read. Save it as .xlsx or CSV and import that.",
    };
  }
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    return { ok: false, error: "This is not an .xlsx or .ods spreadsheet." };
  }
  try {
    const zip = openZip(bytes);
    const sheets = zip.has("content.xml")
      ? await readOds(zip, sheetCollector)
      : await readXlsx(zip, options, sheetCollector);
    if (sheets.length === 0) return { ok: false, error: "The file has no sheets." };
    return { ok: true, sheets };
  } catch (err) {
    if (err instanceof SpreadsheetError) return { ok: false, error: err.message };
    if (err instanceof ZipError || err instanceof XmlError) {
      return { ok: false, error: `The file is damaged or not a spreadsheet (${err.message}).` };
    }
    throw err;
  }
}
