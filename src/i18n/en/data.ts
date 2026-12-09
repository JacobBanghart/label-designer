/**
 * English source: the data area -- variables and mail merge (the Data tab),
 * importing CSV and spreadsheet files, a run's problems, and exporting a run.
 */
export const data = {
  "data.cancel": "Cancel",
  "data.undo": "Undo",

  "data.panel.variables": "Variables",
  "data.panel.import": "Import data",
  "data.panel.importTitle":
    "Load rows from a CSV, Excel (.xlsx) or OpenDocument (.ods) file. The first row names the variables.",
  // Button: remove every variable and row.
  "data.panel.clear": "Clear",
  "data.panel.cleared":
    "Cleared {variables, plural, one {# variable} other {# variables}} and {rows, plural, one {# row} other {# rows}}.",
  "data.panel.newVariable": "New variable name",
  // Button: add the variable typed beside it.
  "data.panel.add": "Add",
  "data.panel.emptyHint":
    "Add a variable, or import a CSV or spreadsheet (or drop one on the label) to use its column headings. Then set any text or barcode to read from it.",
  // Badges beside a variable: whether anything on the label reads it.
  "data.panel.inUse": "in use",
  "data.panel.unused": "unused",
  // Button: put a text box reading the variable on the label.
  "data.panel.insert": "Insert",
  "data.panel.insertLabel": "Insert {name} on the label",
  "data.panel.insertTitle": "Add a text box that reads {name}, in free space on the label",
  "data.panel.removeLabel": "Remove {name}",
  "data.panel.removedVariable": "Removed variable “{name}” and its values.",
  // {names} lists variable names.
  "data.panel.missing": "Bound but not in the data: {names}. Those elements keep their own value.",
  // <link>…</link> is a button that switches to the Design tab.
  "data.panel.bindHint":
    "Insert puts a variable on the label. To bind something already there, select it and pick a column under Source in Design. <link>Go to Design</link>",
  "data.panel.noRows": "No rows yet. Add one, or import a CSV or spreadsheet.",
  "data.panel.addRow": "Add row",
  "data.panel.mailMerge": "Mail merge",
  "data.panel.previous": "Previous record",
  "data.panel.next": "Next record",
  "data.panel.goTo": "Go to record number",
  // After the record number field: "3 of 20".
  "data.panel.ofTotal": "of {total}",
  "data.panel.deleteRecord": "Delete record {row}",
  "data.panel.deletedRecord": "Deleted record {row}.",
  "data.panel.allRecords": "All records",
  "data.panel.filterRows": "Filter rows",
  "data.panel.filterRecords": "Filter records",
  // Toggle: show only rows with problems.
  "data.panel.problems": "Problems ({count})",
  "data.panel.noMatch": "No records match.",
  // Badges on a row: it will not print at all / it prints but should be checked.
  "data.panel.wontPrint": "won’t print",
  "data.panel.check": "check",
  "data.panel.showing": "Showing {shown} of {total}. Filter to find the rest.",

  // A row of the run's problem list; <row>…</row> links to the row.
  "data.problems.row": "<row>Row {row}</row>: {message}",
  "data.problems.more": "…and {count} more.",

  // Row numbers in a sentence: "Skips rows 3 and 4, so ...".
  "data.rows.none": "no rows",
  "data.rows.one": "row {row}",
  "data.rows.list": "rows {list} and {last}",
  "data.rows.more": "rows {list} and {count} more",
  // Between row numbers in a list: "1, 2, 3". Keep any space.
  "data.rows.separator": ", ",
  // A row whose first columns are all empty.
  "data.rows.blank": "(blank)",

  "data.run.blockingOne": "This record won’t print: its barcode won’t encode.",
  "data.run.blocking":
    "{rows, plural, one {# of {total} records won’t print: its barcode won’t encode.} other {# of {total} records won’t print: their barcode won’t encode.}}",
  "data.run.softOne": "This record may not print as intended.",
  "data.run.soft": "{rows} of {total} records may not print as intended.",
  // Button. {verb} is "Print" or "Export".
  "data.run.goValid":
    "{verb, select, Export {{count, plural, one {Export the # valid label} other {Export the # valid labels}}} other {{count, plural, one {Print the # valid label} other {Print the # valid labels}}}}",
  "data.run.verb": "{verb, select, Export {Export} other {Print}}",
  "data.run.anywayVerb": "{verb, select, Export {Export anyway} other {Print anyway}}",
  // Button: go ahead despite warnings. {action} is e.g. "Export PDF".
  "data.run.anyway": "{action} anyway",
  // {rows} is a row list such as "rows 3 and 4".
  "data.run.skippedNote":
    "Skips {rows}, so {count, plural, one {# label} other {# labels}} instead of {total}.",
  "data.run.skippedReport": "Skipped {rows} (barcode won’t encode).",

  "data.export.pdfHint": "One page per record",
  "data.export.pdfHintUnbound": "Nothing is bound to data yet, so every page is the same",
  "data.export.zplHint": "Every label in one file, for Zebra printers",
  // Export menu entry: PNG image files.
  "data.export.pngs": "PNGs",
  "data.export.pngHint": "1-bit, one file per record",
  // In the export menu: "PDF (all 20 records)".
  "data.export.recordCount": "{count, plural, one {# record} other {all # records}}",
  "data.export.nameBy": "Name files by",
  "data.export.byNumber": "Record number",
  "data.export.example": "For example {names}",
  // Dialog title while exporting. {format} is "png", "PDF" or "ZPL".
  "data.export.running": "{format, select, png {Exporting PNGs} other {Exporting {format}}}",
  "data.export.progress": "Export progress",
  "data.export.rendering": "Rendering {done} of {total}…",
  "data.export.savingPdf": "Saving the PDF…",
  "data.export.savingZpl": "Saving the ZPL file…",
  "data.export.buildingZip": "Building the zip…",
  "data.export.done": "Exported {count, plural, one {# label} other {# labels}} to {file}.",
  "data.export.canceled": "Export canceled.",
  "data.export.failed": "Export failed: {error}",
  "data.export.noRecords": "There are no records to export.",
  "data.export.nothing": "Nothing to export",
  // Button. {format} is "PDF", ".zip" or "ZPL".
  "data.export.plain": "Export {format}",
  "data.export.askPng": "{count, plural, one {Export # PNG} other {Export # PNGs}}",
  "data.export.ask":
    "{count, plural, one {Export # label as {format}?} other {Export # labels as {format}?}}",
  "data.export.goToRow": "Go to row {row}",

  "data.import.unreadable": "Could not read that file",
  "data.import.tooLarge": "The file is larger than {mb} MB.",
  "data.import.empty": "The file is empty",
  "data.import.emptySpreadsheet": "The spreadsheet is empty",
  "data.import.noRows": "No rows found",
  "data.import.headersOnly": "The file has headers but no rows",
  // {sheet} is the sheet's name, {error} one of the problems here.
  "data.import.sheetError": "{sheet}: {error}",
  "data.import.oldXls": "Old .xls files can't be read. Save it as .xlsx or CSV and import that.",
  "data.import.notSpreadsheet": "This is not an .xlsx or .ods spreadsheet.",
  "data.import.noSheets": "The file has no sheets.",
  // {detail} is a technical reason, in English.
  "data.import.damaged": "The file is damaged or not a spreadsheet ({detail}).",
  "data.import.tooManyColumns":
    "A sheet uses more than {max} columns. Delete the unused ones and try again.",
  "data.import.tooManyRows": "A sheet has more than {max} rows. Split it into smaller files.",
  "data.import.tooManyCells": "A sheet has too many cells.",
  "data.import.fileTooManyCells": "The file has too many cells.",
  "data.import.odsNotSpreadsheet": "This OpenDocument file is not a spreadsheet.",
  "data.import.notOds": "This is not an OpenDocument spreadsheet.",
  "data.import.notXlsx": "This is not an Excel workbook.",
  "data.import.done":
    "Imported {file}: {rows, plural, one {# record} other {# records}}, {columns, plural, one {# column} other {# columns}} ({names}).",
  "data.import.loaded": "Loaded {rows, plural, one {# row} other {# rows}} from {file}.",
  "data.import.replaced":
    "Replaced {before, plural, one {# row} other {# rows}} with {rows, plural, one {# row} other {# rows}} from {file}.",
} satisfies Record<string, string>;
