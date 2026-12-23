/**
 * English source: the canvas and what surrounds it -- the selection read out
 * to screen readers, hints, the save indicator, toasts, the update notice,
 * and the keyboard-shortcut and touch-gesture help.
 */
export const canvas = {
  // Content of a newly added text element, which the person then types over.
  "canvas.newText": "Text",

  // Spoken descriptions of elements, for screen readers. {text}, {value} and
  // {name} arrive already quoted ('Widget').
  "canvas.describe.text": "Text {text}",
  "canvas.describe.emptyText": "Empty text",
  // {element} is one of the descriptions above; {name} is a merge-data column.
  "canvas.describe.bound": "{element}, variable {name}",
  "canvas.describe.qr": "QR code",
  // {symbology} is a barcode type such as "Code 128".
  "canvas.describe.barcode": "{symbology} barcode",
  // {barcode} is "QR code" or "Code 128 barcode"; {value} what it encodes.
  "canvas.describe.barcodeValue": "{barcode} {value}",
  "canvas.describe.image": "Image",
  "canvas.describe.imageNamed": "Image {name}",
  "canvas.describe.filledRect": "Filled rectangle",
  "canvas.describe.rect": "Rectangle",
  "canvas.describe.filledEllipse": "Filled ellipse",
  "canvas.describe.ellipse": "Ellipse",
  "canvas.describe.line": "Line",
  "canvas.describe.arrow": "Arrow",
  "canvas.describe.pen": "Pen stroke",
  "canvas.selection.none": "Nothing selected",
  "canvas.selection.many": "{count} of {total} elements selected",
  // {element} is a description above; {position} its place in paint order.
  "canvas.selection.one": "{element}, {position} of {total}",

  // Said after a change the canvas cannot show a screen reader: a delete, an
  // undo or a redo. {element} is a description above; {change} one of the
  // removed/restored lines; {selection} the selection as read above.
  "canvas.change.deleted": "Deleted {element}",
  "canvas.change.deletedMany":
    "{count, plural, one {Deleted # element} other {Deleted # elements}}",
  "canvas.change.removed": "{element} removed",
  "canvas.change.removedMany":
    "{count, plural, one {# element removed} other {# elements removed}}",
  "canvas.change.restored": "{element} restored",
  "canvas.change.restoredMany":
    "{count, plural, one {# element restored} other {# elements restored}}",
  "canvas.change.undone": "Undone",
  "canvas.change.redone": "Redone",
  "canvas.change.undoneWith": "Undone: {change}",
  "canvas.change.redoneWith": "Redone: {change}",
  "canvas.change.withSelection": "{change}. {selection}",

  // Hints worded for the pointer in hand: "touch" for a finger, "mouse" otherwise.
  "canvas.hint.nothingSelected.touch":
    "Add a text element, or tap one on the label to edit it. Drag to move, use the handles to resize and rotate.",
  "canvas.hint.nothingSelected.mouse":
    "Add a text element, or click one on the label to edit it. Drag to move, use the handles to resize and rotate.",
  "canvas.hint.enlarge.touch": "Tap to enlarge.",
  "canvas.hint.enlarge.mouse": "Click to enlarge.",
  "canvas.hint.textGesture.touch": "Tip: double-tap the selected text to type on the label.",
  "canvas.hint.textGesture.mouse":
    "Tip: scroll over the selected text to resize it; double-click it, or press Enter, to type on the label.",

  // The phone's editing bar: what the on-screen keyboard is typing into.
  "canvas.context.data": "Data",
  "canvas.context.printer": "Printer settings",
  "canvas.context.labels": "Labels",
  // The label as a whole, when no element is selected.
  "canvas.context.label": "Label",
  "canvas.context.elements": "{count, plural, one {# element} other {# elements}}",
  // {kind} is an element type ("Text"); {name} what it says.
  "canvas.context.named": "{kind}: {name}",

  // The phone's bottom sheet handle: what pressing it does.
  "canvas.sheet.lower": "Lower the panel",
  "canvas.sheet.raise": "Raise the panel",

  "canvas.duplicate.done": "Duplicated as “{name}”.",
  "canvas.duplicate.sameBarcode":
    "{count, plural, one {Duplicated as “{name}”. It has the same barcode: check the barcode value.} other {Duplicated as “{name}”. It has the same barcodes: check the barcode values.}}",

  // Canvas overlay on a barcode that cannot be drawn; {reason} says why.
  "canvas.barcode.willNotPrint": "Will not print: {reason}",

  // The small 1-bit preview, which opens a full-size view.
  "canvas.mono.enlarge": "Enlarge",
  "canvas.mono.enlargeLabel": "Enlarge the 1-bit view",

  // Save indicator beside the label name. Everything is kept in the browser.
  "canvas.save.saved": "Saved on this device",
  "canvas.save.saving": "Saving…",
  "canvas.save.error": "Not saved",
  // Shown for a moment after Ctrl+S.
  "canvas.save.flash": "Saved",
  "canvas.save.errorTitle": "Not saved",
  "canvas.save.errorBody":
    "This label could not be saved in this browser. See the message below the label. Export JSON to keep a copy now.",
  "canvas.save.savedTitle": "Saved in this browser, on this device",
  "canvas.save.savedBody":
    "Labels save by themselves. Close the tab and they'll be here when you come back. They are not uploaded, so other browsers and devices can't see them, and clearing this site's data deletes them. Export JSON to back up this label or move it to another device; Import opens it again.",
  // Added under it in Safari only.
  "canvas.save.safari":
    "Safari can delete a site's data after a week without a visit, so keep an exported copy of labels you need.",
  // Added under it where Sync is offered. {services}: e.g. "Google Drive or Dropbox".
  "canvas.save.cloud":
    "To use your labels on another computer, sync with {services} under Labels, Backup.",
  // Instead of savedBody while a folder is in use, and added under it when none is.
  "canvas.save.folderBody":
    "Labels save by themselves, in this browser and in the folder “{folder}”. If this site's data gets cleared, pick that folder again to get them back.",
  "canvas.save.folder":
    "You can also keep them in a folder, for example one that Google Drive or Dropbox syncs. See Labels, Backup.",
  // Tooltip; {title} is one of the two titles above.
  "canvas.save.buttonTitle": "{title}. Export JSON to back up or move to another device.",
  "canvas.save.close": "Close",
  "canvas.save.exportJson": "Export JSON",
  // <key> marks a key cap; keep Ctrl and S as they are.
  "canvas.save.shortcut": "<key>Ctrl</key>+<key>S</key> saves now.",

  "canvas.toast.dismiss": "Dismiss notification",

  "canvas.update.ready": "A new version of No BS Labels is ready.",
  "canvas.update.reload": "Reload",
  "canvas.update.notNow": "Not now",
  "canvas.update.notNowTitle": "Not now: the new version opens next time",

  // The help dialog.
  "canvas.help.titleTouch": "Gestures and shortcuts",
  "canvas.help.titleKeys": "Keyboard shortcuts",
  "canvas.help.touch": "Touch",
  "canvas.help.section.edit": "Edit",
  "canvas.help.section.select": "Select",
  "canvas.help.section.move": "Move & arrange",
  "canvas.help.section.tools": "Tools",
  "canvas.help.section.view": "View & help",

  // Keyboard shortcuts (src/ui/shortcuts.ts). In each ".keys" message, the
  // parts in `backticks` are key caps: copy them exactly, backticks included,
  // and translate only the words around them. The English must match the
  // keyboard table in docs/keyboard.md.
  "canvas.shortcut.undoRedo.keys": "`Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z`",
  "canvas.shortcut.undoRedo.action": "Undo / redo",
  "canvas.shortcut.save.keys": "`Ctrl/Cmd+S`",
  "canvas.shortcut.save.action": "Save now (it also saves as you go)",
  "canvas.shortcut.copyCutPaste.keys": "`Ctrl/Cmd+C` / `Ctrl/Cmd+X` / `Ctrl/Cmd+V`",
  "canvas.shortcut.copyCutPaste.action": "Copy / cut / paste elements",
  "canvas.shortcut.pasteImport.keys": "`Ctrl/Cmd+V` with an image or PDF copied",
  "canvas.shortcut.pasteImport.action": "Import it",
  "canvas.shortcut.duplicate.keys": "`Ctrl/Cmd+D`",
  "canvas.shortcut.duplicate.action": "Duplicate selection",
  "canvas.shortcut.delete.keys": "`Delete` / `Backspace`",
  "canvas.shortcut.delete.action": "Delete selection",
  "canvas.shortcut.editText.keys": "`Enter` on the canvas",
  "canvas.shortcut.editText.action": "Edit the selected text",
  "canvas.shortcut.scrollResize.keys": "Scroll over selected text",
  // "Type" as in typeface size: resizes the text.
  "canvas.shortcut.scrollResize.action": "Resize the type",
  "canvas.shortcut.tabSelect.keys": "`Tab` / `Shift+Tab` on the canvas",
  "canvas.shortcut.tabSelect.action": "Select the next / previous element",
  "canvas.shortcut.selectAll.keys": "`Ctrl/Cmd+A`",
  "canvas.shortcut.selectAll.action": "Select all",
  "canvas.shortcut.shiftClick.keys": "`Shift`+click",
  "canvas.shortcut.shiftClick.action": "Add/remove from selection",
  "canvas.shortcut.deselect.keys": "`Escape`",
  "canvas.shortcut.deselect.action": "Deselect",
  "canvas.shortcut.contextMenu.keys": "Right-click, `Shift+F10` or `Menu`",
  "canvas.shortcut.contextMenu.action": "Commands for the selection",
  "canvas.shortcut.nudge.keys": "Arrow keys",
  "canvas.shortcut.nudge.action": "Nudge by one device pixel",
  "canvas.shortcut.nudgeTen.keys": "`Shift` + arrows",
  "canvas.shortcut.nudgeTen.action": "Nudge by ten",
  "canvas.shortcut.forwardBack.keys": "`Ctrl/Cmd+]` / `Ctrl/Cmd+[`",
  "canvas.shortcut.forwardBack.action": "Bring forward / send back",
  "canvas.shortcut.suspendSnap.keys": "Hold `Alt` while dragging",
  "canvas.shortcut.suspendSnap.action": "Suspend snapping",
  "canvas.shortcut.rotateFree.keys": "Hold `Shift` while rotating",
  "canvas.shortcut.rotateFree.action": "Rotate freely, without 15° steps",
  "canvas.shortcut.stretchImage.keys": "Hold `Shift` while resizing an image",
  "canvas.shortcut.stretchImage.action": "Stretch it out of proportion",
  "canvas.shortcut.resizeProportion.keys": "Hold `Shift` on a shape or text corner",
  "canvas.shortcut.resizeProportion.action": "Resize it in proportion",
  "canvas.shortcut.reorderLabels.keys": "`Alt+↑` / `Alt+↓` on a saved label",
  "canvas.shortcut.reorderLabels.action": "Reorder the label list",
  "canvas.shortcut.reorderLayers.keys": "`Alt+↑` / `Alt+↓` in Layers",
  "canvas.shortcut.reorderLayers.action": "Bring forward / send back",
  "canvas.shortcut.selectTool.keys": "`V`",
  "canvas.shortcut.selectTool.action": "Select/move tool",
  "canvas.shortcut.textTool.keys": "`T`",
  "canvas.shortcut.textTool.action": "Add text and type it",
  "canvas.shortcut.rectEllipse.keys": "`R` / `O`",
  "canvas.shortcut.rectEllipse.action": "Rectangle / ellipse",
  "canvas.shortcut.lineArrow.keys": "`L` / `A`",
  "canvas.shortcut.lineArrow.action": "Line / arrow",
  "canvas.shortcut.pen.keys": "`P`",
  "canvas.shortcut.pen.action": "Freehand pen",
  "canvas.shortcut.placeShape.keys": "Click, or `Enter`, with a shape tool",
  "canvas.shortcut.placeShape.action": "Place a shape without dragging",
  "canvas.shortcut.scrollPan.keys": "Scroll anywhere but selected text",
  "canvas.shortcut.scrollPan.action": "Pan the view",
  "canvas.shortcut.shiftScroll.keys": "`Shift`+scroll",
  "canvas.shortcut.shiftScroll.action": "Pan sideways",
  "canvas.shortcut.spacePan.keys": "Hold `Space` and drag",
  "canvas.shortcut.spacePan.action": "Pan the view",
  "canvas.shortcut.dragPan.keys": "Right- or middle-drag",
  "canvas.shortcut.dragPan.action": "Pan the view",
  "canvas.shortcut.zoomPointer.keys": "`Ctrl/Cmd`+scroll, or pinch",
  "canvas.shortcut.zoomPointer.action": "Zoom at the pointer",
  "canvas.shortcut.zoomKeys.keys": "`Ctrl/Cmd++` / `Ctrl/Cmd+-` / `Ctrl/Cmd+0`",
  "canvas.shortcut.zoomKeys.action": "Zoom in / out / fit",
  "canvas.shortcut.help.keys": "`?`",
  "canvas.shortcut.help.action": "Show these shortcuts",

  // Touch gestures (src/ui/touchHelp.ts): what a finger does, then what it does to the label.
  "canvas.gesture.tapElement.gesture": "Tap an element",
  "canvas.gesture.tapElement.action": "Select it",
  "canvas.gesture.doubleTapText.gesture": "Double-tap text",
  "canvas.gesture.doubleTapText.action": "Type on the label",
  "canvas.gesture.dragElement.gesture": "Drag an element",
  "canvas.gesture.dragElement.action": "Move it",
  "canvas.gesture.dragHandle.gesture": "Drag a handle",
  "canvas.gesture.dragHandle.action": "Resize or rotate",
  // "Multi-select" is the name of a toggle button on the phone's tool row.
  "canvas.gesture.longPress.gesture": "Long-press, or turn on Multi-select",
  "canvas.gesture.longPress.action": "Add to the selection",
  "canvas.gesture.dragEmpty.gesture": "Drag on empty space",
  "canvas.gesture.dragEmpty.action": "Pan the view",
  "canvas.gesture.pinch.gesture": "Pinch",
  "canvas.gesture.pinch.action": "Zoom",
  "canvas.gesture.drawShape.gesture": "Drag with a shape tool",
  "canvas.gesture.drawShape.action": "Draw the shape",
} satisfies Record<string, string>;
