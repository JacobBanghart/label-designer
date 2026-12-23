/**
 * English source: the library area -- saved labels, trash and backups, label
 * sizes and the stock library, templates, and importing label files and PDFs.
 */
export const library = {
  "library.cancel": "Cancel",
  "library.undo": "Undo",
  // Separates items in a short inline list ("deleted 5m ago, rounded corners").
  "library.listSeparator": ", ",

  // The name of a label that has none. "library.untitledNumbered" must start
  // with this same text: a label still named that way counts as unnamed.
  "library.untitled": "Untitled label",
  // A new label's default name; {n} is 1, 2, 3...
  "library.untitledNumbered": "Untitled label {n}",
  // Name given to a label imported beside one it would otherwise overwrite.
  "library.name.imported": "{name} (imported)",
  // Name given to a label restored beside one with the same id.
  "library.name.restored": "{name} (restored)",

  // The line under a label's name in the list: size, element count, age.
  "library.meta.elements": "{count, plural, one {# element} other {# elements}}",
  "library.meta.records": "{count, plural, one {# record} other {# records}}",
  // {time} is e.g. "5m ago" or "just now".
  "library.meta.deleted": "deleted {time}",
  "library.meta.roundedCorners": "rounded corners",
  "library.meta.listSeparator": ", ",
  "library.time.justNow": "just now",
  // Compact relative times, as short as the language allows.
  "library.time.minutes": "{count}m ago",
  "library.time.hours": "{count}h ago",
  "library.time.days": "{count}d ago",

  "library.panel.title": "Labels",
  // Button: create a new label.
  "library.panel.new": "New",
  // Button: copy the open label.
  "library.panel.duplicate": "Duplicate",
  "library.panel.filter": "Filter labels",
  "library.panel.filterLabel": "Filter labels by name",
  "library.panel.empty": "No saved labels yet.",
  "library.panel.noMatch": "No labels match “{query}”.",
  "library.panel.deleted": "Deleted “{name}”",
  "library.panel.undo": "Undo",
  "library.panel.moved": "{name} moved to position {position} of {total}",
  // Toggle button beside the Labels heading: turns on Reorder mode, where each
  // label's delete button is swapped for Move up / Move down. Keep it short.
  "library.panel.reorder": "Reorder",
  // The same button while Reorder mode is on: ends it. Keep it short.
  "library.panel.reorderDone": "Done",
  // Spoken by screen readers when Reorder mode starts.
  "library.panel.reorderOn":
    "Reordering labels. Each label has Move up and Move down buttons. Press Done or Escape to finish.",
  // Spoken by screen readers when Reorder mode ends.
  "library.panel.reorderOff": "Done reordering labels.",
  "library.panel.clearFilterToReorderLabels": "Clear the filter to reorder labels.",
  "library.panel.clearFilterToReorder": "Clear the filter to reorder.",
  "library.panel.deleteNamed": "Delete {name}",
  "library.panel.deleteTitle": "Delete (kept in Recently deleted)",

  "library.trash.label": "Recently deleted labels",
  "library.trash.title": "Recently deleted",
  "library.trash.titleCount": "Recently deleted ({count})",
  "library.trash.empty": "Nothing deleted recently.",
  "library.trash.restore": "Restore",
  "library.trash.restoreNamed": "Restore {name}",
  "library.trash.hint":
    "The last {count} deleted labels, with their data. The oldest go first if storage runs short.",

  "library.backup.title": "Backup",
  "library.backup.hint":
    "Your labels are kept in this browser only. To move them to another browser, computer or web address, export them all here and import the file there.",
  "library.backup.exportAll": "Export all labels",
  "library.backup.import": "Import backup…",
  // Backup file problems. Each completes "Could not import <file>: ...".
  "library.backup.file.notJson":
    "it is not a JSON file. Backups are the .json files made by Export all labels.",
  "library.backup.file.notBackup": "it is JSON, but not a backup.",
  "library.backup.file.singleLabel":
    "it is a single label design, not a backup. Use Import label to open it.",
  "library.backup.file.notOurs": "it is JSON, but not a backup made by Export all labels.",
  "library.backup.file.newer":
    "it was made by a newer version of No BS Labels (backup format {version}; this one reads up to {supported}). Reload the page to update, then try again.",
  "library.backup.result.nothing": "Everything in that backup is already here. Nothing changed.",
  "library.backup.result.imported": "Imported {labels, plural, one {# label} other {# labels}}.",
  "library.backup.result.importedWithTemplates":
    "Imported {labels, plural, one {# label} other {# labels}} and {templates, plural, one {# template} other {# templates}}.",
  // “(imported)” is the suffix of "library.name.imported"; keep the two the same.
  "library.backup.result.copied":
    "{count, plural, =1 {One came in as an “(imported)” copy beside a different label you already had; nothing was overwritten.} other {# came in as “(imported)” copies beside different labels you already had; nothing was overwritten.}}",
  "library.backup.result.unchanged":
    "{count, plural, one {# label was already here.} other {# labels were already here.}}",
  "library.backup.result.skipped":
    "{count, plural, one {# item in the file could not be read and was left out.} other {# items in the file could not be read and were left out.}}",

  // Sync with Google Drive or Dropbox, under Backup. {service} is one of those names,
  // {services} e.g. "Google Drive or Dropbox".
  "library.cloud.hint":
    "Or sync with your own {services}, to have the same labels on every computer you use. They go straight from this browser to a file there.",
  "library.cloud.sync": "Sync with {service}",
  "library.cloud.syncing": "Syncing with {service}…",
  "library.cloud.done": "Synced with {service}: {count, plural, one {# label} other {# labels}}.",
  "library.cloud.added": "{count, plural, one {# is new here.} other {# are new here.}}",
  "library.cloud.updated":
    "{count, plural, one {# was changed on another computer.} other {# were changed on another computer.}}",
  "library.cloud.removed":
    "{count, plural, one {# was deleted on another computer; it is in Recently deleted.} other {# were deleted on another computer; they are in Recently deleted.}}",
  "library.cloud.copied":
    "{count, plural, one {# was changed in both places, so both versions were kept.} other {# were changed in both places, so both versions were kept.}}",
  "library.cloud.denied": "{service} was not connected. Your labels are still saved here.",
  "library.cloud.network":
    "Could not reach {service}. Check your connection, then sync again. Your labels are still saved here.",
  "library.cloud.refused":
    "{service} did not accept the sync. Try again. Your labels are still saved here.",
  "library.cloud.conflict":
    "Another computer is syncing with {service} right now. Try again in a moment.",
  "library.cloud.full": "Your {service} is full. Your labels are still saved here.",
  // {error}: why, completing the sentence: "library.cloud.damaged" or a "library.backup.file.*" one.
  "library.cloud.unreadable":
    "Could not read the labels in {service}: {error} Nothing was changed.",
  "library.cloud.damaged": "some of them are damaged or were made by a newer version.",

  // Saving to a folder on this computer, under Backup. {folder} is its name.
  "library.folder.hint":
    "Or keep them in a folder on this computer as well. Pick one that Google Drive, Dropbox, OneDrive or iCloud syncs, and your other computers can have the same labels.",
  "library.folder.choose": "Save to a folder…",
  "library.folder.on": "Saving to “{folder}” as you work.",
  "library.folder.savedAt": "Last saved at {time}.",
  "library.folder.paused":
    "Not saving to “{folder}” right now: your browser needs your permission again.",
  "library.folder.allow": "Allow",
  "library.folder.retry": "Try again",
  "library.folder.stop": "Stop saving there",
  "library.folder.started": "Your labels are now saved to “{folder}” too.",
  "library.folder.updated": "Updated from “{folder}”.",
  "library.folder.stopped": "No longer saving to “{folder}”. The file there was left as it is.",
  "library.folder.notAllowed": "Your browser did not allow that folder. Try another one.",
  "library.folder.missing":
    "Could not find “{folder}”. If it was moved or renamed, stop saving there and pick it again. Your labels are still saved in this browser.",
  "library.folder.failed":
    "Could not save to “{folder}”. Your labels are still saved in this browser.",
  "library.folder.unreadable":
    "Could not read the labels in “{folder}”: {error} Nothing was changed.",

  // Label design file problems. Each completes "Could not import <file>: ...".
  "library.file.notJson":
    "it is not a JSON file. Label designs are the .json files made by Export → JSON.",
  "library.file.notObject": "it is JSON, but not a label design (expected an object).",
  "library.file.noElements": 'it is JSON, but not a label design: it has no "elements" list.',
  "library.file.newer":
    "it was saved by a newer version of No BS Labels (format {version}; this one reads up to {supported}). Reload the page to update, then try again.",
  // {reason} is one of the "library.customSize.*" problems below.
  "library.file.badCustomSize": "it is for a custom label size, but {reason}",
  "library.file.unknownSize":
    'it is for a label size this version does not know ({size}). Known sizes: {known}, or "custom" with a customSize.',
  "library.file.unknownDpi":
    "it is for a printer resolution this version does not support ({dpi} DPI). Supported: {supported} DPI.",
  // Joins the two supported resolutions: "203 and 300". Keep the spaces.
  "library.file.and": " and ",
  "library.file.unknownKind":
    "element {n} of {total} is not something this version can draw (kind {kind}).",
  "library.file.unknownElement": "element {n} of {total} is not something this version can draw.",
  "library.file.unreadable": "it could not be read as a label design.",

  "library.storage.full":
    "Browser storage is full. Delete a label or remove an image, then try again.",
  "library.storage.saveFailed": "Could not save.",

  // Completes "Import takes ...".
  "library.import.types":
    "a label design (.json), a PDF or image (PNG, JPEG, GIF, WebP, SVG) for the label, or merge data (.csv, .xlsx, .ods)",

  "library.templates.updated": "Updated the template “{name}”.",
  "library.templates.saved":
    "Saved “{name}” as a template. It is offered on every new, empty label.",
  "library.templates.empty": "This label is empty. Add something to it first, then save it.",
  "library.templates.saveFailed": "Could not save the template.",
  "library.templates.restoreFailed": "Could not restore the template.",
  "library.templates.deleted": "Deleted the template “{name}”.",
  "library.templates.untitled": "Untitled template",
  "library.template.shipping.name": "Shipping label",
  "library.template.shipping.description":
    '4" x 6" with addresses, a barcode and a "Thank you" note',
  "library.template.product.name": "Product label",
  "library.template.product.description": '2" x 1" with name, price and a retail barcode',
  "library.template.badge.name": "Name badge",
  "library.template.badge.description":
    '6" x 4" with name and company variables, for printing a list',

  // The Size menu in the toolbar.
  "library.sizePicker.label": "Size",
  "library.sizePicker.title":
    "Label stock. Browse label stock finds DYMO, Brother and Avery sheets by part number; Custom size sets any other size.",
  "library.sizePicker.stockGroup": "Label stock",
  // Group of custom (measured) sizes in the Size menu.
  "library.sizePicker.customGroup": "Custom",
  "library.sizePicker.browse": "Browse label stock…",
  "library.sizePicker.custom": "Custom size…",

  // {size} is a diameter such as 1.08" or 27.4 mm.
  "library.size.round": "{size} round",
  // {size} is e.g. 3" x 2"; the stock has rounded corners.
  "library.size.rounded": "{size}, rounded",
  // What each stock is for, and where it turns up.
  "library.size.4x6.use": "Shipping label",
  "library.size.4x6.examples": "USPS, UPS, FedEx, DHL and marketplace shipping labels",
  "library.size.4x4.use": "Square label",
  "library.size.4x3.use": "Box label",
  "library.size.3x2.use": "Product label",
  "library.size.3x2.examples": "Product, shelf and storage labels",
  "library.size.2.25x1.25.use": "Barcode label",
  "library.size.2.25x1.25.examples": "Amazon FNSKU, UPC and inventory barcode labels",
  "library.size.2x1.use": "Price label",
  "library.size.2x1.examples": "Price, SKU and small barcode labels",
  "library.size.1.5x1.use": "Mini label",
  "library.size.1x1.use": "Square sticker",
  "library.size.round108.use": "Round sticker",
  "library.size.round144.use": "Round seal",
  "library.size.round144.examples": "Seals, logo stickers and packaging",
  "library.size.receipt80.use": "Receipt",
  "library.size.receipt80.examples":
    '80 mm (3⅛") receipt rolls: shop, POS and kitchen printers. Any length: Custom size…',
  "library.size.receipt58.use": "Small receipt",
  "library.size.receipt58.examples":
    '58 mm (2¼") receipt rolls: portable, card-terminal and pocket printers. Any length: Custom size…',
  "library.size.dymo-30252.use": "Address label",
  "library.size.dymo-99010.use": "Standard address label",
  "library.size.dymo-99012.use": "Large address label",
  "library.size.dymo-30256.use": "Large shipping label",
  "library.size.dymo-30323.use": "Shipping label",
  "library.size.dymo-30330.use": "Return address label",
  "library.size.dymo-30334.use": "Multi-purpose label",
  "library.size.dymo-30336.use": "Small multi-purpose label",
  "library.size.dymo-1744907.use": "4XL shipping label",
  "library.size.dymo-1744907.examples":
    'DYMO LabelWriter 4XL / 5XL. The stock is 104 x 159 mm; the printer prints 4" across.',
  "library.size.brother-dk1201.use": "Standard address label",
  "library.size.brother-dk1208.use": "Large address label",
  "library.size.brother-dk1209.use": "Small address label",
  "library.size.brother-dk1202.use": "Shipping label",
  "library.size.brother-dk2205.use": "62 mm continuous",
  "library.size.brother-dk2205.examples":
    "Continuous roll, any length: change it under Custom size…",
  "library.size.brother-dk2210.use": "29 mm continuous",
  "library.size.brother-dk2210.examples":
    "Continuous roll, any length: change it under Custom size…",
  "library.size.1.25x1.use": "Small barcode label",
  "library.size.1.25x1.examples": "Jewellery, small parts and shelf-edge barcodes",
  "library.size.avery-5160.use": "Address label, 30 per sheet",
  "library.size.avery-5161.use": "Address label, 20 per sheet",
  "library.size.avery-5162.use": "Address label, 14 per sheet",
  "library.size.avery-5163.use": "Shipping label, 10 per sheet",
  "library.size.avery-5164.use": "Shipping label, 6 per sheet",
  "library.size.avery-5167.use": "Return address label, 80 per sheet",
  "library.size.avery-5195.use": "Return address label, 60 per sheet",
  "library.size.avery-22806.use": "Square label, 12 per sheet",
  "library.size.avery-l7160.use": "Address label, 21 per sheet",
  "library.size.avery-l7161.use": "Address label, 18 per sheet",
  "library.size.avery-l7163.use": "Parcel label, 14 per sheet",
  "library.size.avery-l7165.use": "Parcel label, 8 per sheet",
  "library.size.avery-l7173.use": "Shipping label, 10 per sheet",

  "library.stock.title": "Label stock",
  "library.stock.searchPlaceholder": "Search: 5160, DK-1201, 30252, address, 4x6…",
  "library.stock.searchLabel": "Search label stock",
  "library.stock.families": "Kind of stock",
  "library.stock.noMatch": "Nothing matches. Measure your labels and use Custom size… instead.",
  // Badge: a continuous roll, cut to any length.
  "library.stock.continuous": "continuous",
  "library.stock.sheetA4": "A4 sheet",
  "library.stock.sheetLetter": "US Letter sheet",
  // A continuous roll's width: "62 mm wide".
  "library.stock.mmWide": "{width} mm wide",
  "library.stock.hint":
    "Sheets print through the print dialog onto US Letter or A4 label sheets. Sizes are the makers’ published ones; check a new stock with a test print first.",
  "library.family.all": "All",
  "library.family.thermal": "Thermal rolls",
  "library.family.thermal.hint": 'Zebra, Rollo and other 4" direct-thermal printers',
  "library.family.dymo": "DYMO",
  "library.family.brother": "Brother DK",
  "library.family.letter": "Letter sheets",
  "library.family.letter.hint": "Avery sheets for office printers, US Letter",
  "library.family.a4": "A4 sheets",
  "library.family.a4.hint": "Avery sheets for office printers, A4",
  "library.family.receipt": "Receipts",

  // The Custom size dialog.
  "library.customSize.title": "Label size",
  "library.customSize.shape": "Shape",
  "library.customSize.rect": "Rectangle",
  "library.customSize.round": "Round",
  "library.customSize.width": "Width ({unit})",
  "library.customSize.height": "Height ({unit})",
  "library.customSize.diameter": "Diameter ({unit})",
  "library.customSize.radius": "Corner radius ({unit}, optional)",
  "library.customSize.limits":
    "As on screen, {min} to {max} {unit} a side. Nothing prints in rounded corners.",
  "library.customSize.limitsRound": "As on screen, {min} to {max} {unit} a side.",
  // Button: use the size entered.
  "library.customSize.apply": "Apply",
  // {shape} is "rect" or "round"; {min} and {max} include the unit.
  "library.customSize.form.notNumbers":
    "{shape, select, round {The diameter must be numbers.} other {Width and height must be numbers.}}",
  "library.customSize.form.range":
    "{shape, select, round {The diameter must be between {min} and {max}.} other {Width and height must be between {min} and {max}.}}",
  "library.customSize.form.shortSide": "One side must be {max} or less, to fit across a printer.",
  "library.customSize.form.radius":
    "Corner radius must be between 0 and {max} (half the shorter side).",
  // {reason} is one of the lower-case problems below.
  "library.customSize.form.unusable": "This size is not usable: {reason}",
  // Problems with a custom size. They complete a sentence ("This size is not
  // usable: ...", "it is for a custom label size, but ..."), so they start in
  // lower case.
  "library.customSize.notObject": "the custom size is missing or not an object.",
  "library.customSize.badShape": 'the custom size\'s shape must be "rect" or "round".',
  "library.customSize.notNumbers": "the custom size needs a numeric width and height in inches.",
  "library.customSize.roundNotSquare": "a round label's width and height must be equal.",
  "library.customSize.sideRange": "each side must be between {min} and {max} in (got {got} in).",
  "library.customSize.shortSide": "one side must be {max} in or less, to fit across a printer.",
  "library.customSize.radiusRange":
    "the corner radius must be between 0 and half the shorter side.",

  // Importing a PDF.
  "library.pdf.opening": "Opening {file}...",
  "library.pdf.unreadable": "Could not read {file}. Is it a PDF?",
  "library.pdf.rendering": "Rendering {file}...",
  "library.pdf.renderingPage": "Rendering page {n} of {total}...",
  "library.pdf.pageBlank": "Page {page} of {file} is blank.",
  "library.pdf.nothing": "{file} has nothing on its page to import.",
  "library.pdf.allBlank": "Every page of {file} is blank.",
  // Notes after a PDF import: "{file}: imported page 2 of 3, turned 90° to fit the label."
  "library.pdf.notes": "{file}: {notes}.",
  "library.pdf.importedPage": "imported page {page} of {total}",
  "library.pdf.rotated": "turned 90° to fit the label",
  // Toast when the label took its size from the PDF: {size} is "2" x 1"".
  "library.pdf.sized":
    "This label is {size}, to match your PDF. If your labels are a different size, change it in the Size menu.",
  // Name of a label made from one page of a PDF: "Labels p2".
  "library.pdf.pageName": "{name} p{page}",
  "library.pdf.skippedBlank":
    "{count, plural, one {Skipped blank page {pages}.} other {Skipped blank pages {pages}.}}",
  "library.pdf.importedPages":
    "{count, plural, one {Imported # page of {file} as a new label, and opened “{name}”.} other {Imported # pages of {file} as new labels, and opened “{name}”.}}",
  "library.pdf.picker.title": "Which page?",
  "library.pdf.picker.detail": "{file} has {count} pages. Choose one to put on this label.",
  "library.pdf.picker.page": "Page",
  "library.pdf.picker.pageN": "Page {page}",
  "library.pdf.picker.allTitle": "Each page becomes a label of its own, cropped and turned to fit",
  "library.pdf.picker.all": "All {count} as separate labels",
  "library.pdf.picker.import": "Import page {page}",
} satisfies Record<string, string>;
