/**
 * English source: the app shell -- toolbar, sidebar tabs, status messages,
 * the empty label's card, the phone's More sheet, and the dialogs' shared
 * buttons.
 */
export const app = {
  // Name of a label that has none yet.
  "app.untitled": "Untitled label",
  "app.close": "Close",
  "app.cancel": "Cancel",
  "app.done": "Done",
  "app.undo": "Undo",
  "app.redo": "Redo",
  // Verb: select the elements a warning is about.
  "app.select": "Select",
  "app.copies": "Copies",
  "app.units": "Units",
  "app.unitsTitle": "Unit used for positions and sizes",
  // The 1-bit preview: the label exactly as a thermal printer burns it, black or white dots only.
  "app.monoView": "1-bit view",

  // Status pills: a visually hidden word read before the message.
  "app.status.info": "Info",
  "app.status.success": "Done",
  "app.status.warning": "Warning",
  "app.status.error": "Error",
  "app.status.dismiss": "Dismiss message",
  "app.status.dismissTitle": "Dismiss",

  // Toolbar
  "app.toolbar.undoTitle": "Undo (Ctrl/Cmd+Z)",
  "app.toolbar.redoTitle": "Redo (Ctrl/Cmd+Shift+Z)",
  // Tool name on the toolbar; short.
  "app.tool.select": "Select",
  "app.tool.selectTitle": "Select and move (V)",
  "app.tool.multiSelect": "Multi-select",
  "app.tool.multiSelectTitle": "Taps add to the selection instead of replacing it (or long-press)",
  // Tool name on the toolbar; short.
  "app.tool.text": "Text",
  "app.tool.textTitle": "Add text (T)",
  // Tool name on the toolbar; short.
  "app.tool.image": "Image",
  "app.tool.imageTitle": "Add an image or PDF (or drop or paste one on the label)",
  // Tool name on the toolbar (a menu of barcode types); short.
  "app.tool.barcode": "Barcode",
  // Tool name on the toolbar, short for rectangle; keep very short.
  "app.tool.rect": "Rect",
  "app.tool.rectTitle": "Rectangle (R) -- drag on the label, or click or press Enter to place one",
  "app.tool.ellipse": "Ellipse",
  "app.tool.ellipseTitle": "Ellipse (O) -- drag on the label, or click or press Enter to place one",
  "app.tool.line": "Line",
  "app.tool.lineTitle": "Line (L) -- drag on the label, or click or press Enter to place one",
  "app.tool.arrow": "Arrow",
  "app.tool.arrowTitle": "Arrow (A) -- drag on the label, or click or press Enter to place one",
  // The freehand drawing tool; short.
  "app.tool.pen": "Pen",
  "app.tool.penTitle": "Freehand pen (P) -- drag on the label",
  "app.tools.earlier": "Earlier tools",
  "app.tools.more": "More tools",

  // What each barcode type is for, under its name in the Barcode menu.
  "app.barcode.code128": "Any text or number. The general-purpose choice.",
  "app.barcode.ean13": "Retail product codes: UPC-A (12 digits) or EAN-13 (13 digits).",
  "app.barcode.qr": "Square 2D code. Scannable by any phone camera.",
  "app.barcode.code39": "Older warehouse and industry systems: capitals, digits, - . $ / + %.",
  "app.barcode.itf14": "Shipping cartons: a 14-digit GTIN.",
  "app.barcode.gs1_128": "Supply-chain data with GS1 identifiers, like (01)GTIN(10)lot.",
  "app.barcode.datamatrix": "Small square 2D code for parts, healthcare and compact labels.",
  "app.barcode.pdf417": "Stacked 2D code for IDs, tickets and freight with lots of data.",
  // A QR code that holds Wi-Fi login details.
  "app.barcode.wifi": "Wi-Fi QR",
  "app.barcode.wifiHint": "Lets a phone join your network by scanning it.",

  // Export menu
  // Menu name; noun/verb as on a toolbar button.
  "app.export": "Export",
  "app.export.pdfSheetHint": "A full sheet, every label on its die-cut",
  "app.export.pdfHint": "Print-ready, exact physical size",
  "app.export.pngHint": "1-bit, native resolution",
  "app.export.zplHint": "For Zebra printers, with your ZPL printer settings",
  "app.export.jsonHint": "The design, for re-import",
  // Shown in bold before the barcode problems that stopped an export.
  "app.export.blocked": "Not exported",
  // {format}: PDF, PNG or ZPL.
  "app.export.exporting": "Exporting {format}...",
  // {format}: PDF, PNG or ZPL.
  "app.export.done": "{format} exported.",
  "app.export.failed": "Export failed: {error}",

  // Import
  // Button: open a file.
  "app.import": "Import",
  "app.import.title":
    "Open a label (.json), add a PDF or image to this one, or load merge data (.csv, .xlsx, .ods)",
  "app.import.failed": "Could not import {file}: {error}",
  // {types}: the list of file types Import accepts.
  "app.import.wrongType": "Could not import {file}. Import takes {types}.",
  "app.import.notImage": "{file} is not an image or PDF.",
  "app.import.unreadable": "Could not read {file}.",
  // A file dropped on the landing page didn't reach the editor, which opened for it.
  "app.import.dropMissing": "The file didn’t come through. Drop it on the label, or use Import.",
  "app.import.backupFailed": "Could not import the backup.",
  // {summary}: what was loaded, e.g. "Loaded 12 rows from items.csv."
  "app.import.dataLoaded": "{summary} Bind text or barcodes to them.",
  "app.import.dataReplaced":
    "{summary} {count, plural, one {It replaced the record that was there.} other {It replaced the # records that were there.}}",
  // A product list was imported onto an empty label. The button makes the labels.
  "app.import.products":
    "{count, plural, one {This looks like a product list. Make a label for it, with name, price and barcode?} other {This looks like a product list. Make labels for all # products, with name, price and barcode?}}",
  "app.import.makeProductLabels": "Make labels",
  "app.import.sameLabel": "“{name}” is already in your labels, unchanged. Opened it.",
  "app.import.asCopy": "Imported as “{name}”. “{other}” was left as it was.",
  "app.import.done": "Imported “{name}”.",

  // Label links: /app#label=..., which open a label made elsewhere, often by
  // an AI agent (docs/agents.md). {error} is one of the "app.link.*"
  // problems below or a "library.file.*" one.
  "app.link.failed": "Could not open the label in this link: {error}",
  "app.link.damaged": "the link is damaged or cut short. Ask for the link again.",
  // {kb}: the size limit in kilobytes, e.g. 256.
  "app.link.tooLarge":
    "its label is larger than {kb} KB, the most a link can carry. Use a .json file and Import instead.",
  "app.link.unsupported":
    "this browser cannot read compressed label links. Update it, or use a .json file and Import instead.",
  // A label link can carry merge data (CSV) for its label: "&data=...".
  // {opened}: what opening the label did, e.g. "Imported “Price tag”."
  "app.link.dataLoaded":
    "{opened} {rows, plural, one {Its merge data came too: # record, in the Data tab.} other {Its merge data came too: # records, in the Data tab.}}",
  // {error}: what is wrong with the CSV, e.g. "The file has headers but no rows".
  "app.link.badData": "its merge data could not be read ({error}).",
  // {kb}: the size limit in kilobytes, e.g. 256.
  "app.link.dataTooLarge":
    "its merge data is larger than {kb} KB, the most a link can carry. Import the data as a file instead.",
  "app.link.dataWithoutLabel": "it has merge data but no label.",

  // An AI agent running in this browser used one of the editor's agent tools
  // (WebMCP, docs/agents.md) to change the open label. Shown so the person
  // always sees it happen; their Undo reverses it.
  "app.agent.changed": "An AI agent in this browser changed the label. Undo reverses it.",
  // The same, for the label's merge data.
  "app.agent.dataSet":
    "An AI agent in this browser replaced the merge data: {rows, plural, one {# record} other {# records}}.",

  // Labels: saving, duplicating, deleting
  "app.saveFailed": "Could not save.",
  // Name given to a duplicated label.
  "app.duplicate.name": "{name} copy",
  "app.duplicate.selectBarcodes": "{count, plural, one {Select barcode} other {Select barcodes}}",
  "app.backup.downloaded":
    "Downloaded a backup of {count, plural, one {# label} other {# labels}}. Import it with Import backup… wherever you want them.",
  "app.label.restored": "Restored “{name}”.",
  "app.label.deleted": "Deleted “{name}”.",
  "app.label.recentlyDeleted": "Recently deleted",
  "app.offlineReady": "No BS Labels is saved on this device and now works offline.",

  // Printing
  "app.print.routeUnavailable": "That print route is unavailable.",
  "app.print.testFailed": "Test print failed.",
  "app.print.serialConnected": "Serial port connected. Print now sends labels straight to it.",
  // Stands in for a printer's name in "To any printer, instead of straight to {name}".
  "app.print.theUsbPrinter": "the USB printer",
  // Stands in for a port's name in "To any printer, instead of straight to {name}".
  "app.print.theSerialPort": "the serial port",
  // Tag after the Print button's text saying the route; keep the parentheses.
  "app.print.route.usb": "(USB)",
  "app.print.route.serial": "(Serial)",
  "app.print.route.zpl": "(ZPL)",
  "app.print.directTitle": "Send straight to the connected printer, no dialog",
  "app.print.dialogTitle": "Open the system print dialog",
  "app.print.moreOptions": "More print options",
  "app.print.thisRecord": "Print this record only",
  "app.print.thisRecordHint":
    "{copies, plural, one {Record {n} of {total}, as previewed} other {Record {n} of {total}, as previewed, # copies}}",
  "app.print.withDialog": "Print with the system dialog",
  "app.print.withDialogTextHint": "The label as an image, to any printer, instead of ZPL text",
  "app.print.withDialogHint": "To any printer, instead of straight to {name}",
  "app.print.fromWindows": "Print from Windows",

  // The USB button beside Print
  "app.usb.usbPrinter": "USB printer: {name}",
  "app.usb.serialPrinter": "Serial printer: {name}",
  // Stands in for an unknown printer's name in "USB printer: {name}".
  "app.usb.connectedFallback": "connected",
  "app.usb.connect": "Connect a USB printer",
  "app.usb.connectedTitle": "{name} connected",
  "app.usb.windowsTitle": "Printing from Windows: your options",
  "app.usb.connectTitle": "Connect a USB label printer: print with no dialog",
  // Short button text for a serial-port printer; USB stays "USB".
  "app.usb.serial": "Serial",

  // Phone toolbar
  // Button that opens the rest of the toolbar on a phone.
  "app.more": "More",
  "app.shortcuts": "Keyboard shortcuts",
  "app.shortcutsTitle": "Keyboard shortcuts (?)",

  // Canvas and view
  "app.canvas": "Label canvas",
  "app.canvasHelp":
    "Tab and Shift+Tab select elements, arrow keys move them, Enter edits text. With a shape tool chosen, Enter places a shape. Press question mark for all shortcuts.",
  "app.monoViewTitle":
    "Show the label exactly as the printer will burn it: 1 bit, dithered, at the printer's resolution",
  "app.zoomOut": "Zoom out",
  "app.zoomIn": "Zoom in",
  "app.zoomLevel": "Zoom level",
  // Button: zoom so the whole label fits the window.
  "app.zoomFit": "Fit",
  "app.zoomFitTitle": "Fit the label to the window, and recenter it (Ctrl/Cmd+0)",
  "app.clipped":
    "{count, plural, one {# element extends past the label and will be cut off when printed.} other {# elements extend past the label and will be cut off when printed.}}",
  // Elements that sit only in a band of the label the printer cannot print (e.g. a DK roll's edge strips).
  "app.clippedBand":
    "{count, plural, one {# element sits where the printer can’t print.} other {# elements sit where the printer can’t print.}}",
  "app.clipped.moveOnto": "Move onto label",

  // Sidebar tabs
  "app.tab.design": "Design",
  // The merge-data tab.
  "app.tab.data": "Data",
  // The merge-data tab with its number of records.
  "app.tab.dataCount": "Data ({count})",
  "app.tab.printer": "Printer",
  "app.tab.labels": "Labels",
  "app.nothingSelected": "Nothing selected.",
  "app.selectionNote":
    "{count, plural, one {An element is selected.} other {# elements are selected.}}",
  "app.editInDesign": "Edit in Design",
  "app.preview.hide": "Hide",
  "app.preview.show": "Show",
  "app.preview.exact": "Exactly what gets burned — 1 bit, no gray.",
  "app.preview.hidden": "Show the 1-bit view: exactly what the printer will produce.",
  "app.preview.fullTitle": "1-bit view — {width} × {height} px @ {dpi} DPI",
  "app.preview.fullHint":
    "Exactly the pixels that get burned. Set the print dialog to “Actual size” or output will be rescaled.",
  "app.preview.fullRegion": "Full-size 1-bit view",
  "app.diagnostics": "Diagnostics",
  // Name of the label the test pattern opens in.
  "app.testPattern.name": "Test pattern",
  "app.testPattern.open": "Open test pattern",
  "app.testPattern.opened": "Opened “{name}” as a new label. “{other}” is unchanged.",
  "app.testPattern.hint":
    "Opens a new label with a tonal ramp and step wedge, for checking which grays survive 1-bit conversion at your darkness setting.",

  // The empty label's card
  "app.empty.close": "Close templates",
  "app.empty.title": "This label is empty",
  // <kbd> chunks are keys; keep T and R.
  "app.empty.tipDraw":
    "Press <kbd>T</kbd> to type text, or <kbd>R</kbd> and click or drag on the label for a box.",
  "app.empty.tipDrop": "Drop or paste an image, PDF or spreadsheet straight onto the label.",
  // <kbd> chunks are keys; keep ? and Ctrl.
  "app.empty.tipKeys":
    "Press <kbd>?</kbd> for every shortcut. Scroll to pan, <kbd>Ctrl</kbd>+scroll to zoom.",
  "app.empty.templates": "Start from a template",
  "app.empty.yourTemplates": "Your templates",
  // Hint under a template the user saved: "Yours" means made by you.
  "app.empty.yours": "Yours · {description}",
  "app.empty.deleteTemplate": "Delete template “{name}”",
  "app.empty.deleteTemplateTitle": "Delete template",
  "app.empty.importPdf": "Import a PDF label…",

  // First-visit introduction and the about line
  "app.intro.label": "About No BS Labels",
  // Keep "No BS Labels" in English, inside <strong>.
  "app.intro.text":
    "<strong>No BS Labels</strong> makes and prints thermal labels in your browser. Free, no account. Your labels save by themselves on this computer, so you can close the tab and come back.",
  "app.intro.close": "Close introduction",
  // Link to the page saying why this app exists.
  // Name of the app icon at the left of the toolbar, a link to the landing page.
  "app.home": "Home page",
  // Bar across the top of a test copy of the app (the staging site). Saved
  // labels live in the browser per site, so they don't follow people to the
  // real site; the backup file moves them.
  "app.testCopy.text":
    "This is a test version. Labels saved here stay here: back them up, then import the file on the real site.",
  // Button: download every saved label as one backup file. Short.
  "app.testCopy.backup": "Back up",
  // Link to the same editor on the real site.
  "app.testCopy.open": "Go to the real site",
  "app.about.why": "Why",
  "app.about.privacy": "Privacy",
  // Link to the source code.
  "app.about.source": "Source",
  "app.about.donate": "Donate",
  "app.about.line": "No BS Labels: free, MIT licensed",
  // Keep the sponsor's name, Ferrix, inside <link>.
  // <link> is Ferrix's logo (an image): keep the tag; only the words around it are shown.
  "app.about.sponsor": "Powered by <link>Ferrix</link>",

  // Anonymous usage stats and crash reports (only on the official site), one
  // switch for both. The notice is shown once on a first visit; the switch is
  // in the Printer tab. A crash report says where in the app's own code an
  // error happened, never the error's message.
  "app.stats.heading": "Usage stats and crash reports",
  // Checkbox in the Printer tab.
  "app.stats.toggle": "Share anonymous usage stats and crash reports",
  // Under the checkbox. <link> opens the page listing every field sent.
  "app.stats.hint":
    "Which buttons and printers get used, whether printing worked, and where the app hit an error. Only used to improve the app. Never your labels, names, files or error messages. <link>What's sent</link>",
  // Instead of app.stats.hint when the browser has Global Privacy Control on.
  "app.stats.gpc":
    "Off: your browser asks sites not to share your data (Global Privacy Control), so nothing is sent.",
  "app.stats.noticeLabel": "About usage stats and crash reports",
  "app.stats.notice":
    "This site counts anonymous usage (which buttons and printers get used, whether printing works, crashes), only to improve the app. Never your labels, names or files.",
  // Link: the page listing every field sent.
  "app.stats.whatsSent": "What's sent",
  // Button in the notice: turns the stats off.
  "app.stats.turnOff": "Turn off",
  "app.stats.close": "Close the note about usage stats and crash reports",
  // Shown after Turn off.
  "app.stats.turnedOff": "Usage stats and crash reports are off. The switch is in the Printer tab.",

  // Feedback. The button sits beside the zoom controls (keep it short) and in the help dialog.
  "app.feedback.button": "Feedback",
  "app.feedback.buttonTitle": "Say what's missing or broken",
  // A card shown once, after the first print or export that worked.
  "app.feedback.askLabel": "Feedback request",
  "app.feedback.ask":
    "Did that do what you needed? If something was missing or nearly stopped you, please say so.",
  "app.feedback.give": "Give feedback",
  "app.feedback.close": "Close the feedback request",
  // The form comes from another server: it can be blocked, or the browser offline.
  "app.feedback.failed": "The feedback form didn't load. You can use GitHub instead.",
  "app.feedback.github": "Open GitHub",
  // The phone's More sheet
  "app.more.title": "Label options",
  "app.more.name": "Name",
  "app.more.labels": "Labels",
  "app.more.thisLabel": "This label",
  "app.more.orientation": "Orientation",
  "app.more.fileAndHelp": "File and help",
  "app.more.import": "Import…",
  "app.more.importHint": "A label, an image or PDF, or merge data",
  "app.more.help": "Help",
  "app.more.helpHint": "Gestures and keyboard shortcuts",
  "app.phoneTitle": "Label name: {name}. Rename",

  // The label's name in the toolbar
  "app.name.title": "Rename this label (Enter to keep, Escape to cancel)",
  "app.name.label": "Label name",

  // The Labels menu
  "app.labels.menu": "Labels",
  "app.labels.menuLabel": "Labels: switch, new, duplicate or manage",
  // Said of the label open in the editor right now.
  "app.labels.openNow": "Open now",
  "app.labels.new": "New label",
  "app.labels.newHint": "Blank, at this size",
  "app.labels.duplicate": "Duplicate this label",
  "app.labels.duplicateHint": "A copy of “{name}”, with its data",
  "app.labels.saveTemplate": "Save as template",
  "app.labels.saveTemplateHint": "Offer this design, size and all, on every new label",
  "app.labels.manage": "Manage labels…",
  "app.labels.manageAll": "Manage all {count} labels…",
  "app.labels.manageHint": "Reorder, delete and recently deleted, in the Labels tab",

  // The phone's editing bar, shown while a field has the keyboard
  // Followed by what is being edited, e.g. "Editing Text".
  "app.editing": "Editing",

  // The sidebar's divider and the phone's sheet handle
  "app.resizer.label": "Resize sidebar",
  "app.resizer.title": "Drag to resize the sidebar. Double-click to reset.",
  // The sidebar's landmark name, and its Design / Data / Printer / Labels tab list.
  "app.sidebar": "Editor panel",
  "app.sidebar.tabs": "Panel sections",
  // {action}: "Raise the panel" or "Lower the panel".
  "app.sheetHandle.title": "{action} (drag, or ↑ / ↓)",
} satisfies Record<string, string>;
