/** English source: the print area (printing, printers, export). */
export const print = {
  // printMessages.ts
  // e.g. "3 records × 2 copies"
  "print.breakdown":
    "{records, plural, one {# record} other {# records}} × {copies, plural, one {# copy} other {# copies}}",
  // The Print button with nothing to count. Keep it short.
  "print.button": "Print",
  // The Print button when a click prints several labels. Keep it short.
  "print.button.count": "Print {count, plural, one {# label} other {# labels}}",
  // The same on a narrow toolbar, without the noun: "Print 120". Keep it short.
  "print.button.short": "Print {count}",
  "print.confirm.title": "Print {count, plural, one {# label} other {# labels}}?",
  "print.confirm.recordsCopies":
    "{records, plural, one {# record} other {# records}}, {copies, plural, one {# copy} other {# copies}} of each.",
  "print.confirm.records":
    "One for each of the {records, plural, one {# record} other {# records}} in the Data tab.",
  "print.confirm.copies": "{copies, plural, one {# copy} other {# copies}} of this label.",
  // The go-ahead button of the confirm: "Print 24".
  "print.confirm.go": "Print {count}",
  "print.preparing.count": "Preparing {count, plural, one {# label} other {# labels}}...",
  "print.preparing.one": "Preparing the label...",
  // How many labels were sent: "3 labels". Used inside print.sent.*.
  "print.sent.labels": "{count, plural, one {# label} other {# labels}}",
  // {breakdown} is print.breakdown: "6 labels (3 records × 2 copies)".
  "print.sent.labelsBreakdown": "{count, plural, one {# label} other {# labels}} ({breakdown})",
  // {labels} is print.sent.labels; {printer} is the printer's product name.
  "print.sent.printer":
    "Sent {labels} to {printer} over {via, select, serial {the serial port} other {USB}}.",
  "print.sent.thePrinter":
    "Sent {labels} to the printer over {via, select, serial {the serial port} other {USB}}.",
  "print.sent.dialogText": "Sent {labels} to the print dialog as ZPL text.",
  "print.sent.dialog": "Sent {labels} to the print dialog.",

  // printPlan.ts: the title and go-ahead button of the dialog before printing.
  "print.plan.labelCantPrint": "This label can’t print",
  "print.plan.recordCantPrint": "This record can’t print",
  "print.plan.nothing": "Nothing to print",
  "print.plan.thisRecord": "Print this record?",
  "print.plan.thisLabel": "Print this label?",
  // Button: print despite warnings.
  "print.plan.goAnyway": "Print anyway",
  "print.plan.goCountAnyway": "Print {count} anyway",

  // printChecklist.ts: the settings to check before printing. Each step is a
  // setting, as the print dialog or the Printer tab names it, and its value.
  // {width} × {height} {unit}: a paper size, e.g. "4 × 6 in", "50 × 30 mm".
  "print.checklist.paper": "{width} × {height} {unit}",
  "print.checklist.paperLandscape":
    "{width} × {height} {unit} (or {height} × {width} {unit}, Landscape)",
  "print.checklist.resolution": "Resolution",
  // {dpi} is 203 or 300.
  "print.checklist.resolutionValue": "{dpi} DPI — match your printer",
  "print.checklist.altPhone":
    "On a phone or tablet: export a PDF, then print it from your printer's app at 100%.",
  "print.checklist.altBrowser":
    "To skip this dialog, open this page in Chrome or Edge and connect the printer over USB.",
  "print.checklist.altConnectAbove": "Print often? Connect the printer above to skip the dialog.",
  "print.checklist.altConnectTab":
    "Print often? Connect the printer in the Printer tab to skip the dialog.",
  // {printer} is the USB printer's product name.
  "print.checklist.usbIntro": "Print goes straight to {printer}, with no dialog to set up.",
  "print.checklist.usbIntroUnnamed":
    "Print goes straight to the USB printer, with no dialog to set up.",
  "print.checklist.upsideDown": "Upside down",
  // "Direction" and "Flipped" are the Printer tab's setting and option.
  "print.checklist.upsideDownValue": "set Direction to Flipped",
  "print.checklist.offCenter": "Off center",
  // "Offset X / Y" and "Print test label" are the Printer tab's fields and button.
  "print.checklist.offCenterValue": "adjust Offset X / Y, then Print test label",
  "print.checklist.faint": "Faint or blotchy",
  // "Darkness" is the Printer tab's setting.
  "print.checklist.faintValue": "change Darkness",
  "print.checklist.textIntro":
    "Print opens the dialog with the label as ZPL text, for the text-only queue:",
  "print.checklist.printer": "Printer",
  // "Generic / Text Only" is the Windows driver's name; keep it in English.
  "print.checklist.textPrinterValue": "your Generic / Text Only queue (e.g. Zebra RAW)",
  "print.checklist.otherSettings": "Other settings",
  "print.checklist.otherSettingsValue": "leave them: only the text reaches the printer",
  "print.checklist.textTip":
    "Any other printer prints pages of code. For an ordinary print, use the arrow beside Print.",
  "print.checklist.dialogIntro": "Print opens the system print dialog. Set it up once like this:",
  // "Save as PDF" is the browser print dialog's own destination name.
  "print.checklist.printerValue": "your label printer, not Save as PDF",
  "print.checklist.paperSize": "Paper size",
  "print.checklist.margins": "Margins",
  "print.checklist.marginsValue": "None",
  "print.checklist.scale": "Scale",
  // "Actual size" and "Fit to page" are the print dialog's options.
  "print.checklist.scaleValue": "100% (Actual size), not Fit to page",
  "print.checklist.headers": "Headers and footers",
  "print.checklist.headersValue": "Off",
  // {paper} is a paper size, e.g. "4 × 6 in".
  "print.checklist.windowsTip":
    "On Windows, set the paper size to {paper} in the printer's Printing preferences (its driver), and keep scale at 100%.",

  // PrintFlow.tsx
  // {message} says why, often from the printer or browser.
  "print.flow.failed": "Print failed: {message}",
  "print.flow.unknownError": "unknown",
  "print.flow.noTransport": "No print transport registered.",
  "print.flow.checklistTitle": "Before the print dialog opens",
  "print.flow.openDialog": "Open print dialog",
  "print.flow.dontShow": "Don’t show this again",
  "print.flow.cancel": "Cancel",
  // {row} is a spreadsheet row number in the Data tab.
  "print.flow.goToRow": "Go to row {row}",

  // PrintChecklist.tsx: button, on phones and tablets.
  "print.checklist.exportPdf": "Export PDF",
  // PrintGuide.tsx (Printer tab)
  "print.guide.title": "Print checklist",
  "print.guide.showBefore": "Show this before printing",

  // Preflight.tsx: follows "Not printed:" or "Not exported:" (a heading in
  // bold), so the one-barcode forms start in lower case. {message} says why
  // the barcode cannot be drawn; {value} is the start of its content.
  "print.preflight.manyEmpty":
    "{count} barcodes would come out blank. The first is empty: {message}.",
  "print.preflight.many": "{count} barcodes would come out blank. The first, “{value}”: {message}.",
  "print.preflight.oneEmpty": "an empty barcode would come out blank. {message}.",
  "print.preflight.one": "the barcode “{value}” would come out blank. {message}.",
  "print.preflight.selectThem": "Select them",
  "print.preflight.selectIt": "Select it",
  "print.preflight.dismiss": "Dismiss barcode warning",

  // directUsbNotice.ts: shown in the Printer tab instead of the USB setup.
  "print.usbNotice.noWebUsb":
    "Direct USB printing needs Chrome or Edge on a computer; use Print instead.",
  "print.usbNotice.phone": "Direct USB printing needs a computer; use Print or export a PDF.",
  // PrintTips.tsx: the "ⓘ" popover beside Print.
  "print.tips.title": "Print tips",
  "print.tips.close": "Close print tips",
  // PrinterResolution.tsx (Printer tab)
  "print.resolution.heading": "Printer",
  // {dpi} is 203.
  "print.resolution.common": "{dpi} DPI (most printers)",
  "print.resolution.dpi": "{dpi} DPI",
  "print.resolution.hint":
    "Find it on the printer’s label or spec sheet. Labels follow it and keep their physical size, so the same design prints the same on either.",

  // PrinterPanel.tsx: the Printer tab's direct USB section.
  "print.usb.heading": "Direct USB",
  // <b>…</b> is the printer's name, in bold.
  "print.usb.connected": "Connected: <b>{name}</b>",
  // {maker} is the manufacturer.
  "print.usb.connectedMaker": "Connected: <b>{name}</b> ({maker})",
  // Stands in for a USB printer with no product name.
  "print.usb.printer": "printer",
  "print.usb.intro":
    "Print without the system dialog. Most computers need a one-time step first: the setup shows it for yours.",
  "print.usb.change": "Change printer",
  "print.usb.setUp": "Set up and connect…",
  "print.usb.forgot": "Forgot {name}. Print uses the system dialog until you connect it again.",
  "print.usb.forget": "Forget printer",
  "print.usb.connectedHint":
    "Print sends labels straight to this printer. To use the system dialog for a print, use the arrow beside Print.",
  "print.device.language": "Printer language",
  // {reason} says why a language is suggested (print.suggest.*).
  "print.device.suggested": "Suggested: {reason}",
  "print.device.darkness": "Darkness (0–{max})",
  "print.device.speedTspl": "Speed (1–8)",
  "print.device.speedZpl": "Speed (in/s)",
  "print.device.gap": "Label gap (mm)",
  "print.device.zplGap": "The label gap comes from the printer’s own media calibration.",
  // Receipt paper width.
  "print.device.paperWidth": "Paper width",
  "print.device.mm": "{mm} mm",
  "print.device.printsMiddle":
    "Prints the middle {mm} mm: the printhead is narrower than the paper.",
  "print.device.tooWide":
    "This label is {width} mm wide: anything outside the middle {mm} mm will not print.",
  "print.device.afterReceipt": "After each receipt",
  // Verb: cut the paper.
  "print.device.cut": "Cut",
  // Verb: feed the paper on.
  "print.device.feed": "Feed",
  "print.device.feedLines": "Feed (lines)",
  "print.device.continuous": "Receipt paper is continuous: each receipt is as long as the label.",
  "print.device.printing": "Printing...",
  "print.device.testPrint": "Print test label",
  // "TOP" is printed on the test label in English; keep it as is.
  "print.device.testHintReceipt":
    "Prints a label with TOP at the top and an arrow pointing right, to check the receipt is centred and complete.",
  "print.device.testHint":
    "Prints a label with TOP at the top and an arrow pointing right. If TOP is at the bottom, switch Direction. If the corner ticks sit unevenly, adjust the offsets.",
  // Below the test label button. <link> opens the printer report form on
  // GitHub (an issue form), so keep "GitHub" in the sentence.
  "print.device.report":
    "How did it print? <link>Send a printer report</link> (on GitHub). It helps the next person with the same printer.",
  // {language} is TSPL, ZPL or ESC/POS.
  "print.device.resetDone": "{language} settings reset to defaults.",
  "print.device.undo": "Undo",
  "print.device.reset": "Reset to defaults",
  "print.device.hintTspl": "TSPL: Rollo, TSC and most of their rebadges.",
  "print.device.hintZpl":
    "ZPL: Zebra and printers that emulate it. Verified in software, not yet on a printer.",
  "print.device.hintEscpos":
    "ESC/POS: 80 mm and 58 mm receipt printers. Verified in software, not yet on a printer.",
  "print.device.direction": "Direction",
  "print.device.flipped": "Flipped",
  "print.device.normal": "Normal",
  "print.device.flippedHint": "Use Flipped if labels come out upside down.",
  "print.device.offsetX": "Offset X (dots)",
  "print.device.offsetY": "Offset Y (dots)",
  "print.device.offsetHint": "Offsets nudge the whole label; 13 dots is about 1/16″ at 203 DPI.",

  // transports/webusb/profile.ts: why a printer language is suggested.
  "print.suggest.zebra": "Zebra printers speak ZPL.",
  "print.suggest.receiptMaker": "This maker's printers are receipt printers.",
  "print.suggest.receiptPaper": "This label is receipt paper.",
  "print.suggest.tspl": "Most label printers speak TSPL.",

  // UsbSetupDialog.tsx: connecting a USB (or serial) printer.
  "print.setup.connectedToast": "Printer connected. Print now sends labels straight to it.",
  "print.setup.usbPrinter": "USB printer",
  // Stands in for a USB printer with no product name.
  "print.setup.printer": "Printer",
  // <b>…</b> is the printer's name, in bold.
  "print.setup.connected":
    "Connected: <b>{name}</b>. Print sends labels straight to it, with no dialog. For the system dialog, use the arrow beside Print.",
  "print.setup.connectedMaker":
    "Connected: <b>{name}</b> ({maker}). Print sends labels straight to it, with no dialog. For the system dialog, use the arrow beside Print.",
  "print.setup.settingsHint":
    "The printer’s language (TSPL, ZPL or ESC/POS), darkness, direction and a test label are in the Printer tab.",
  "print.setup.settings": "Printer settings",
  "print.setup.windowsTitle": "Printing from Windows",
  "print.setup.title": "Connect a USB label printer",
  "print.setup.troubleshooting": "Troubleshooting",
  "print.setup.serialConnectedToast":
    "Serial port connected. Print now sends labels straight to it.",
  "print.setup.guide": "Full setup guide",
  "print.setup.tryUsb": "Try USB anyway",
  "print.setup.connect": "Connect printer",
  "print.setup.serialHeading": "Printer on a serial port?",
  // <b>…</b> is the port's name, in bold.
  "print.setup.serialConnected": "Connected: <b>{name}</b>. Print sends labels straight to it.",
  "print.setup.serialSettings": "Serial settings",
  "print.setup.serialIntro":
    "Some printers show up as a serial (COM) port instead: USB serial, Bluetooth, or a vendor’s virtual COM port.",
  "print.setup.serialConnect": "Connect a serial port",
  "print.setup.intro":
    "Print straight to a thermal label printer, with no print dialog. Works with printers that speak TSPL: Rollo, TSC and most of their rebadges. Zebra (ZPL) and receipt printers (ESC/POS) are supported too, verified in software but not yet on a printer.",
  "print.setup.yourComputer": "Your computer",
  "print.setup.justTesting": "Just testing?",
  // <b>…</b> is the name of the button (print.setup.connect).
  "print.setup.linuxQuick":
    "Linux’s printer driver holds the printer, so release it first. This lasts until you unplug the printer. Paste into a terminal, then press <b>Connect printer</b>:",
  "print.setup.copyQuick": "Copy the quick test command",
  "print.setup.permanent": "Set it up permanently",
  "print.setup.permanentIntro":
    "A udev rule releases the printer every time it is plugged in. Printing through the system dialog keeps working.",
  // <code>lsusb</code> is a command; keep it. {example} is a USB id like 09c5:0588.
  "print.setup.usbIdLabel": "Printer id: run <code>lsusb</code> and copy the ID, like {example}",
  "print.setup.badId": "That is not an id like {example}.",
  "print.setup.copyPermanent": "Copy the permanent setup command",
  "print.setup.replug": "Then unplug the printer and plug it back in.",
  "print.setup.mac":
    "There is usually nothing to set up: press <b>Connect printer</b> and pick the printer. (Not tested on a Mac yet; if it fails, Print with the system dialog still works.)",
  "print.setup.chromeos":
    "Not tested on ChromeOS yet. Press <b>Connect printer</b>; if the printer cannot be claimed, use Print with the system dialog.",
  "print.setup.copied": "Copied",
  "print.setup.copy": "Copy",

  // SerialPanel.tsx (Printer tab)
  "print.serial.heading": "Serial port",
  "print.serial.intro":
    "For printers that show up as a serial (COM) port: USB serial, Bluetooth, or a vendor’s virtual COM port. Works on Windows too, with no dialog.",
  "print.serial.change": "Change port",
  "print.serial.connect": "Connect serial port…",
  "print.serial.disconnected": "Disconnected {name}. Print uses the system dialog again.",
  "print.serial.disconnect": "Disconnect",
  "print.serial.baud": "Baud rate",
  "print.serial.flow": "Flow control",
  // No flow control.
  "print.serial.flowNone": "None",
  "print.serial.flowHardware": "Hardware (RTS/CTS)",
  "print.serial.lineHint":
    "Match the printer’s own serial settings; 9600 is the usual default. USB and Bluetooth ports ignore both.",

  // transports: messages from printing straight to a printer, shown after
  // "Print failed: " or in the Printer tab.
  "print.transport.windowsBlocked":
    "Windows' printer driver is holding this printer, so the browser cannot open it over USB. Print with the system dialog instead.",
  "print.transport.usbNotFound":
    "No compatible printer found. Check it is plugged in, switched on and not in a mode the computer cannot see (some printers have a USB mode switch), then try again.",
  "print.transport.usbBlocked":
    "The browser blocked USB access for this page. Allow USB devices for this site in the browser's site settings, then try again.",
  "print.transport.usbInUse":
    "The printer is in use by another program or the operating system's driver. Close it or detach the driver, then try again.",
  // {message} is the browser's own error text, usually English.
  "print.transport.usbConnectFailed": "Could not connect to the printer: {message}",
  "print.transport.noEndpoint": "That device has no bulk printer endpoint.",
  // {status} is a USB status code ("stall", "babble"); keep it as is.
  "print.transport.transfer": "Transfer {status} after {bytes} bytes.",
  "print.transport.claimFailed":
    "Could not claim the printer. The operating system is probably still holding it (on Linux, the usblp kernel module). See docs/direct-usb.md.",
  "print.transport.usbStale":
    "The browser lost its connection to the printer, usually because it was replugged or its driver changed.",
  "print.transport.reloadToReconnect":
    "Reload the page to reconnect the printer. Your label is kept.",
  "print.transport.reload": "Reload",
  // "Connect printer" is a button's name.
  "print.transport.noPrinter": "No printer connected. Use Connect printer first.",
  // Stands in for a USB printer with no product name: "Could not forget the printer."
  "print.transport.thePrinter": "the printer",
  "print.transport.forgetFailed": "Could not forget {name}.",
  // A serial port's name; {id} is a USB id like 0a5f:0164.
  "print.transport.usbSerial": "USB serial {id}",
  "print.transport.bluetoothSerial": "Bluetooth serial port",
  "print.transport.serialBlocked":
    "The browser blocked serial ports for this page. Allow them in the browser's site settings, then try again.",
  "print.transport.serialPickFailed": "Could not pick a serial port: {message}",
  "print.transport.serialInUse":
    "The serial port is in use by another program. Close it (on Windows, also any printer set up on this COM port), then try again.",
  "print.transport.serialOpenFailed": "Could not open the serial port: {message}",
  "print.transport.serialNotWritable": "The serial port cannot be written to.",
  "print.transport.serialStopped": "The serial port stopped mid-label: {message}",
  "print.transport.noSerial": "No serial printer connected. Connect one first.",
  "print.transport.noBrowser": "No browser environment available to print in.",
  "print.transport.noFrameWindow": "Print frame has no content window.",
  "print.transport.dialogFailed": "Could not open the print dialog.",
  "print.transport.frameNotLoaded": "The print frame did not load. Try exporting a PDF.",
  "print.transport.nothingToPrint": "Nothing to print.",
  // Printed on the alignment test sheet for sheet labels. {name} is the
  // sheet's product name, e.g. "Avery 5163".
  "print.alignment.title": "{name} alignment test",
  "print.alignment.scale": "Print at 100% (Actual size)",
  // Under a ruler on the alignment sheet.
  "print.alignment.mm": "25 mm",
  "print.alignment.inch": "1 inch",

  // core/transport.ts: a run of labels that failed partway.
  "print.transport.stoppedAt": "Stopped at label {label}: {message}",

  // TextQueueSetup.tsx: ZPL through a Windows "Generic / Text Only" queue.
  // Windows' own menu and driver names (Settings › Bluetooth & devices ›
  // Printers & scanners …, "Generic / Text Only") should match what Windows
  // shows in your language. <b> and <i> are bold and italic; <code> is code.
  "print.textQueue.step1":
    "<b>Add a printer by hand.</b> Settings › Bluetooth & devices › Printers & scanners › Add device › <i>Add manually</i>, then <i>Add a local printer or network printer with manual settings</i>.",
  "print.textQueue.step2":
    "<b>Use the printer’s existing USB port.</b> Choose <i>Use an existing port</i> and pick the one your Zebra’s normal queue uses, like <code>USB001</code> (it is listed under that printer’s Printer properties › Ports).",
  "print.textQueue.step3":
    "<b>Pick the Generic / Text Only driver.</b> Manufacturer <i>Generic</i>, printer <i>Generic / Text Only</i>. If asked, use the driver that is already installed.",
  // {name} is an example queue name, "Zebra RAW".
  "print.textQueue.step4":
    "<b>Name it</b> something like <i>{name}</i>. Don’t share it or make it the default. Your normal Zebra queue keeps working beside it.",
  "print.textQueue.heading": "Zebra on Windows: text queue",
  // A small badge.
  "print.textQueue.untestedBadge": "Untested",
  "print.textQueue.intro":
    "For ZPL printers. Print sends the label as ZPL text through a “Generic / Text Only” print queue, which passes it to the printer unchanged. Not yet tested on a printer. Labelary, a ZPL renderer, draws the output exactly as previewed.",
  "print.textQueue.setUp": "Set up the queue (once, about two minutes)",
  "print.textQueue.enable": "Print ZPL through the text queue",
  "print.textQueue.onHint":
    "Print opens the dialog with the label as ZPL text: pick <b>{name}</b> (your Generic / Text Only queue). Any other printer prints pages of code. For an ordinary print, use the arrow beside Print.",
  // WindowsPrintHelp.tsx
  "print.windows.blocked":
    "<b>Windows is holding this printer.</b> Its printer driver keeps USB printers to itself, so Chrome and Edge cannot open them directly (“Access denied”). Nothing is wrong with the printer. Print one of these ways instead:",
  "print.windows.intro":
    "Windows’ printer driver keeps USB printers to itself, so the browser cannot print to them directly. These work instead:",
  "print.windows.driverHeading": "Print with the driver (recommended)",
  // <b>Print</b> is the app's Print button; {paper} is a paper size, e.g. "4 × 6 in".
  "print.windows.driver":
    "Install the printer’s Windows driver, press <b>Print</b> and pick the printer. Set the paper size to <b>{paper}</b> in the driver (Settings › Printers & scanners › your printer › Printing preferences), and keep the dialog’s scale at 100%.",
  "print.windows.printDialog": "Print with the dialog",
  "print.windows.serial":
    "If the printer shows up as a COM port (many receipt and Bluetooth printers do), print to it directly, with no dialog.",
  "print.windows.zplHeading": "Zebra and other ZPL printers",
  "print.windows.zpl":
    "Send ZPL through a “Generic / Text Only” queue, which Windows already has. A two-minute setup, once. Not yet tested on a printer.",
  "print.windows.textQueue": "Set up a text queue",
  "print.windows.noZadig":
    "Don’t replace the printer’s driver with WinUSB (Zadig): the browser could then reach it, but Windows and every other program would stop printing to it.",

  // SheetPrintDialog.tsx: printing onto a sheet of labels (Avery-style).
  // US Letter paper.
  "print.sheet.letter": "Letter",
  // {name} is the sheet's product name, e.g. "Avery 5163".
  "print.sheet.title": "Print on {name} sheets",
  "print.sheet.start": "Start at position",
  "print.sheet.position": "Position {n}",
  "print.sheet.startAt": "Start at position {n}",
  "print.sheet.rowColumn":
    "Row {row}, column {column}. Pick a later position to use up a partly used sheet.",
  "print.sheet.fill": "Fill the rest of the sheet",
  // {perSheet} is how many labels one sheet holds.
  "print.sheet.summary":
    "{labels, plural, one {# label} other {# labels}} on {sheets, plural, one {# sheet} other {# sheets}} of {perSheet}.",
  // <b>…</b> is bold. "Actual size", "Fit to page", "None" and "Default" are
  // the print dialog's own options. {paper} is A4 or Letter.
  "print.sheet.dialogSetup":
    "<b>In the print dialog:</b> paper <b>{paper}</b>, scale <b>100%</b> (“Actual size”), never “Fit to page”. Margins: <b>None</b> or Default.",
  "print.sheet.alignmentHint":
    "New to this stock or printer? Print the alignment test on plain paper first and hold it over a sheet against a light.",
  "print.sheet.alignmentTest": "Print alignment test",
  "print.sheet.go": "Print {count, plural, one {# label} other {# labels}}",
  // SheetPicker.tsx: which sheet of a spreadsheet workbook to import.
  "print.sheetPicker.summary":
    "{rows, plural, one {# row} other {# rows}}, {columns, plural, one {# column} other {# columns}}",
  "print.sheetPicker.title": "Which sheet?",
  // {file} is the workbook's file name.
  "print.sheetPicker.detail":
    "{file} has {count} sheets with data. Its first row becomes the variable names.",
  "print.sheetPicker.legend": "Sheet",
  // {name} is the sheet's name in the workbook, e.g. "Sheet1".
  "print.sheetPicker.import": "Import {name}",
  "print.sheetPicker.importSheet": "Import sheet",
} satisfies Record<string, string>;
