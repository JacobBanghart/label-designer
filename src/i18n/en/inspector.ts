/**
 * English source: the inspector area -- the property panels for one element
 * and for a selection, the Layers list, the canvas context menu, the label's
 * problem list, and the barcode validation messages they show.
 */
export const inspector = {
  // Shared across the property panels.
  // Field label: font size in points.
  "inspector.sizePt": "Size (pt)",
  "inspector.rotation": "Rotation",
  // Field label: the typeface.
  "inspector.font": "Font",
  "inspector.verticalAlign": "Vertical align",
  // Field label: bold and italic.
  "inspector.style": "Style",
  "inspector.bold": "Bold",
  "inspector.italic": "Italic",
  // Buttons that turn the element to 0°, 90°, 180° or 270°.
  "inspector.quickRotate": "Quick rotate",
  // Paint order: move the element one step behind / in front of the others.
  "inspector.sendBack": "Send back",
  "inspector.bringForward": "Bring forward",
  "inspector.deleteElement": "Delete element",
  // Line thickness of a shape.
  "inspector.stroke": "Stroke",
  // Field label: whether a shape is filled.
  "inspector.fill": "Fill",
  // A shape drawn as its outline only.
  "inspector.outline": "Outline",
  // A shape filled in black.
  "inspector.solid": "Solid",
  "inspector.moveOntoLabel": "Move onto label",
  // A length field's label with its unit: "Stroke (mm)".
  "inspector.lengthLabel": "{label} ({unit})",

  // Alignment choices (text alignment, and aligning elements to each other).
  "inspector.align.left": "Left",
  "inspector.align.center": "Center",
  "inspector.align.right": "Right",
  "inspector.align.top": "Top",
  "inspector.align.middle": "Middle",
  "inspector.align.bottom": "Bottom",

  // Text panel.
  "inspector.text.title": "Text",
  // Field label: the words the text element shows.
  "inspector.text.content": "Content",
  // Field label: text alignment within its box.
  "inspector.text.align": "Align",

  // Position and size; {unit} is in, mm or px.
  "inspector.geometry.x": "X ({unit})",
  "inspector.geometry.y": "Y ({unit})",
  "inspector.geometry.width": "Width ({unit})",
  "inspector.geometry.height": "Height ({unit})",
  "inspector.geometry.lockAspect": "Lock aspect ratio",
  "inspector.geometry.lockedTitle":
    "Width and height keep their proportions. Hold Shift while dragging a handle to stretch.",
  "inspector.geometry.unlockedTitle": "Width and height change independently.",

  // Orientation of the whole label.
  "inspector.orientation": "Orientation",
  // Label wider than tall (landscape). Button text; keep short.
  "inspector.orientation.wide": "Wide",
  // Label taller than wide (portrait). Button text; keep short.
  "inspector.orientation.tall": "Tall",
  "inspector.orientation.round": "Round labels have no orientation",
  "inspector.orientation.square": "Square labels have no orientation",
  "inspector.orientation.now":
    "{shape, select, wide {The label is wide now} other {The label is tall now}}",
  "inspector.orientation.turn":
    "{shape, select, wide {Turn the label wide, taking its contents with it} other {Turn the label tall, taking its contents with it}}",

  // One-click placement on the label.
  "inspector.place.heading": "Place on label",
  // Tooltips of the placement buttons.
  "inspector.place.left": "Left edge",
  "inspector.place.centreX": "Centre across",
  "inspector.place.right": "Right edge",
  "inspector.place.top": "Top edge",
  "inspector.place.centreY": "Centre down",
  "inspector.place.bottom": "Bottom edge",
  // Tooltip of an edge button; {edge} is one of the tooltips above.
  "inspector.place.edgeTitle": "{edge} (keeps 1/16 in clear)",
  // Screen-reader names of the placement buttons, for one element or a selection.
  "inspector.place.leftName":
    "{subject, select, selection {Move the selection to the label's left edge} other {Move the element to the label's left edge}}",
  "inspector.place.centreXName":
    "{subject, select, selection {Centre the selection horizontally on the label} other {Centre the element horizontally on the label}}",
  "inspector.place.rightName":
    "{subject, select, selection {Move the selection to the label's right edge} other {Move the element to the label's right edge}}",
  "inspector.place.topName":
    "{subject, select, selection {Move the selection to the label's top edge} other {Move the element to the label's top edge}}",
  "inspector.place.centreYName":
    "{subject, select, selection {Centre the selection vertically on the label} other {Centre the element vertically on the label}}",
  "inspector.place.bottomName":
    "{subject, select, selection {Move the selection to the label's bottom edge} other {Move the element to the label's bottom edge}}",

  // What happens to text longer than its box.
  "inspector.fit.heading": "Long text",
  "inspector.fit.grow": "Grow box",
  "inspector.fit.growTitle": "The box grows taller to hold every line",
  "inspector.fit.shrink": "Shrink text",
  "inspector.fit.shrinkTitle": "The type gets smaller until it fits the box",
  "inspector.fit.fixed": "Fixed box",
  "inspector.fit.fixedTitle": "The box keeps its size; extra lines are cut off",
  "inspector.fit.shrinkToFit": "Shrink to fit",
  // {size} is a font size in points.
  "inspector.fit.overflowShrink":
    "<b>Text doesn’t fit its box.</b> Even at the smallest size, {size} pt, it is cut off when printed.",
  "inspector.fit.overflowLines":
    "<b>Text doesn’t fit its box.</b> {fit} of {total} lines fit; the label is cut off exactly as shown.",
  "inspector.fit.shrunk": "Printing at {size} pt to fit (set size {setSize} pt).",

  // Font picker. {name} is a typeface name, or "Mixed".
  "inspector.font.button": "Font: {name}",
  "inspector.font.inter": "Clean grotesque, crisp when small",
  "inspector.font.robotoCondensed": "Narrow, fits long addresses",
  "inspector.font.robotoSlab": "Slab serif, sturdy on thermal paper",
  "inspector.font.nunito": "Rounded and friendly",
  "inspector.font.jetbrainsMono": "Monospace, for codes and SKUs",
  "inspector.font.sansSerif": "This computer's sans-serif",
  "inspector.font.serif": "This computer's serif",
  "inspector.font.monospace": "This computer's monospace",

  // Shapes panel.
  "inspector.shape.rect": "Rectangle",
  "inspector.shape.ellipse": "Ellipse",
  "inspector.shape.line": "Line",
  "inspector.shape.arrow": "Arrow",
  "inspector.shape.freehand": "Freehand",
  "inspector.shape.cornerRadius": "Corner radius",
  "inspector.shape.arrowhead": "Arrowhead",
  "inspector.shape.points":
    "{count, plural, one {# point. Resize the box to scale the path — the points are stored relative to it.} other {# points. Resize the box to scale the path — the points are stored relative to it.}}",

  // Image panel.
  "inspector.image.title": "Image",
  "inspector.image.inkLost":
    "<b>Most of this image won’t print.</b> Its grays and colors are lighter than the cut-off, so the printer leaves them blank.",
  // Button: switch the image to the "Photo" rendering below.
  "inspector.image.usePhoto": "Use Photo",
  "inspector.image.showMono": "Show 1-bit view",
  // How the image becomes black and white.
  "inspector.image.rendering": "Rendering",
  "inspector.image.lineArt": "Line art",
  "inspector.image.lineArtHint": "Hard black and white. Best for logos and text.",
  "inspector.image.photo": "Photo",
  "inspector.image.photoHint": "Dithered gray simulation. Best for photographs.",
  // {value} is 1 to 254.
  "inspector.image.threshold": "Threshold ({value})",
  // Field label: whether black and white are swapped.
  "inspector.image.invert": "Invert",
  "inspector.image.normal": "Normal",
  "inspector.image.inverted": "Inverted",
  // Field label for the action below: the image's white background.
  "inspector.image.background": "Background",
  // Button: turn the image's white areas transparent.
  "inspector.image.clearWhite": "Make white transparent",
  "inspector.image.clearWhiteHint":
    "The white in this image covers anything beneath it, on screen and in print. Make it transparent to let that show through.",
  // Shown after the button above was used; Undo (Ctrl+Z) restores the white.
  "inspector.image.whiteCleared": "White is now transparent. Undo puts it back.",
  // <link> is a button that turns on the 1-bit view.
  "inspector.image.originalHint":
    "The canvas shows the original image, not the halftoned result. <link>Show 1-bit view</link> to see what actually prints.",
  "inspector.image.originalHintPlain":
    "The canvas shows the original image, not the halftoned result. Show the 1-bit view to see what actually prints.",

  // Barcode panel.
  "inspector.barcode.wifiTitle": "Wi-Fi QR code",
  "inspector.barcode.qrTitle": "QR code",
  // {name} is a barcode standard: "Code 128 barcode".
  "inspector.barcode.title": "{name} barcode",
  "inspector.barcode.symbology": "Symbology",
  // Field label: what a QR code holds.
  "inspector.barcode.content": "Content",
  "inspector.barcode.contentText": "Text or link",
  "inspector.barcode.contentWifi": "Wi-Fi network",
  // Field label: the data the barcode encodes.
  "inspector.barcode.value": "Value",
  "inspector.barcode.ecc": "Error correction",
  // A QR error correction level: "M - 15%".
  "inspector.barcode.eccLevel": "{level} - {percent}%",
  "inspector.barcode.eccHint": "Higher survives more scuffing, but holds less data.",
  "inspector.barcode.showText": "Print the value underneath",
  // {reason} is one of the barcode errors below.
  "inspector.barcode.willNotPrint": "Will not print: {reason}",
  "inspector.barcode.hint.ean13": "12 digits for a UPC-A, 13 for an EAN-13, check digit last.",
  "inspector.barcode.hint.itf14": "14 digits, check digit last.",
  "inspector.barcode.hint.code39": "Capitals, digits, spaces and - . $ / + %.",
  "inspector.barcode.hint.gs1_128":
    "Each Application Identifier in brackets, then its data: (01)09506000134352(10)ABC123.",
  "inspector.barcode.hint.datamatrix": "Any text, including accented Latin letters.",
  "inspector.barcode.hint.pdf417":
    "Any text, including accented Latin letters; holds hundreds of characters.",
  // The width of a barcode's thinnest bar: printer dots and millimetres.
  "inspector.barcode.dots": "{count, plural, one {# dot ({mm} mm)} other {# dots ({mm} mm)}}",
  // {dots} is the message above. A "square" is a 2D code's smallest cell.
  "inspector.barcode.tooDense":
    "{shape, select, square {Too dense to scan reliably: the thinnest square is {dots} wide. Make it wider.} other {Too dense to scan reliably: the thinnest bar is {dots} wide. Make it wider.}}",
  "inspector.barcode.belowGs1":
    "Below GS1's minimum for logistics labels: the thinnest bar is {dots} wide; GS1 asks for at least {minMm} mm ({minDots} dots at {dpi} DPI). Make it wider.",
  // {dots} is already formatted, e.g. "2 dots (0.25 mm)"; {minDots} a whole number of printer dots.
  "inspector.barcode.belowCode128":
    "Bars too thin to scan reliably: the thinnest bar is {dots} wide; Code 128 needs at least {minDots} dots at {dpi} DPI. Make the box wider or the value shorter.",
  "inspector.barcode.scannable":
    "{shape, select, square {Scannable at {dpi} DPI: the thinnest square is {dots} wide.} other {Scannable at {dpi} DPI: the thinnest bar is {dots} wide.}}",

  // Why a barcode's value cannot be encoded. Shown after "Will not print:"
  // and in problem lists. {name} is a barcode standard or a GS1 field such
  // as "(01) GTIN"; GS1 field names stay in English.
  "inspector.barcode.error.noValue": "No value",
  "inspector.barcode.error.code128Ascii": "Code 128 takes printable ASCII only",
  "inspector.barcode.error.ean13Invalid": "Invalid EAN-13",
  "inspector.barcode.error.qrTooLong":
    "Too long for QR version {version} at ECC {ecc} ({bytes} bytes)",
  "inspector.barcode.error.gs1TooLong": "Too long for GS1-128 ({max} characters)",
  "inspector.barcode.error.boxTooSmall2d":
    "Needs at least {needW}x{needH} px for this much data; box is {boxW}x{boxH}",
  "inspector.barcode.error.boxTooNarrow":
    "Needs at least {need} px wide for this value; box is {box} px",
  "inspector.barcode.error.code39Lower": "Code 39 has no lower case: use capitals",
  "inspector.barcode.error.code39Char":
    "Code 39 takes 0-9, A-Z, space and - . $ / + % only, not “{char}”",
  "inspector.barcode.error.latin1": "{name} takes Latin-1 text only, not “{char}”",
  "inspector.barcode.error.codewords": "Too long for {name} ({count} codewords; at most {max})",
  "inspector.barcode.error.digitsOnly": "{name} takes digits only",
  // Lower case: it follows a field name, as in "(01) GTIN: check digit should be 3, not 4".
  "inspector.barcode.error.checkDigit": "check digit should be {expected}, not {actual}",
  "inspector.barcode.error.upcCheckDigit":
    "12 digits is a UPC-A, whose check digit should be {expected}, not {actual}. For an EAN-13 enter all 13 digits ({ean})",
  "inspector.barcode.error.ean13Length": "UPC-A needs 12 digits and EAN-13 needs 13, got {got}",
  "inspector.barcode.error.itf14AddCheck":
    "ITF-14 needs 14 digits; with its check digit this is {full}",
  "inspector.barcode.error.itf14Length": "ITF-14 needs 14 digits, got {got}",
  // {error} is the check-digit message above.
  "inspector.barcode.error.itf14Prefixed": "ITF-14 {error}",
  "inspector.barcode.error.gs1Brackets":
    "Write each Application Identifier in brackets, e.g. (01)09506000134352",
  "inspector.barcode.error.gs1Unreadable": "Can't read “{text}”: expected (AI)data",
  "inspector.barcode.error.gs1NoAis": "No Application Identifiers",
  // {ai} is a GS1 Application Identifier number, such as 01.
  "inspector.barcode.error.gs1NoData": "({ai}) has no data",
  "inspector.barcode.error.gs1BadChar": "({ai}) has a character GS1 does not allow",
  "inspector.barcode.error.gs1Chars": "({ai}) takes {length} characters, got {got}",
  "inspector.barcode.error.gs1AiTooLong": "({ai}) is too long",
  "inspector.barcode.error.gs1Digits": "{name} takes {length} digits, got {got}",
  "inspector.barcode.error.gs1MaxChars": "{name} takes at most {length} characters, got {got}",
  "inspector.barcode.error.gs1FieldError": "{name}: {error}",
  // YYMMDD is the date format (year, month, day); {data} is what was typed.
  "inspector.barcode.error.gs1Date": "{name} is YYMMDD; {data} is not a date",

  // Wi-Fi QR code form.
  "inspector.wifi.ssid": "Network name",
  "inspector.wifi.security": "Security",
  "inspector.wifi.securityWpa": "WPA2 / WPA3",
  "inspector.wifi.securityWep": "WEP (old)",
  "inspector.wifi.securityNone": "None (open network)",
  "inspector.wifi.password": "Password",
  "inspector.wifi.passwordHint": "Anyone who can see the label can read it from the code.",
  "inspector.wifi.hidden": "Hidden network",
  "inspector.wifi.hint":
    "Point a phone camera at the code to join. It must match the router exactly.",
  "inspector.wifi.addCaption": "Add the network name and password as text",
  "inspector.wifi.problem.noSsid": "Enter the network name.",
  "inspector.wifi.problem.ssidTooLong":
    "Network names are at most 32 bytes. Check it matches the router exactly.",
  // "None" is the security choice inspector.wifi.securityNone.
  "inspector.wifi.problem.noPassword":
    "Enter the password, or set security to None for an open network.",
  "inspector.wifi.problem.wpaLength": "WPA passwords are 8 to 63 characters.",
  "inspector.wifi.problem.wepLength": "WEP keys are 5 or 13 characters, or 10 or 26 hex digits.",
  // Printed on the label under the code, for joining by hand.
  "inspector.wifi.captionSsid": "Wi-Fi: {ssid}",
  "inspector.wifi.captionPassword": "Password: {password}",

  // Where a field's content comes from: typed here, or a merge data column.
  "inspector.binding.source": "Source",
  "inspector.binding.fixed": "Fixed value",
  "inspector.binding.notInData": "{column} (not in data)",
  // {label} is the field's name ("Content", "Value"); {column} a data column.
  "inspector.binding.boundLabel": "{label} (from {column}, read-only)",
  "inspector.binding.noColumn":
    'No column named "{column}" in the loaded data. Prints the fallback value shown.',
  "inspector.binding.fromData":
    "From the data: record {index} of {count}. Edit it in the Data tab.",
  "inspector.binding.noValue":
    'No record has a value for "{column}" yet. Prints the fallback value shown.',

  // Several elements selected.
  "inspector.multi.selected": "{count} selected",
  // What a selection holds, joined into a list: "2 rectangles, 1 text".
  "inspector.multi.count.text": "{count, plural, other {# text}}",
  "inspector.multi.count.rect": "{count, plural, one {# rectangle} other {# rectangles}}",
  "inspector.multi.count.ellipse": "{count, plural, one {# ellipse} other {# ellipses}}",
  "inspector.multi.count.line": "{count, plural, one {# line} other {# lines}}",
  "inspector.multi.count.arrow": "{count, plural, one {# arrow} other {# arrows}}",
  "inspector.multi.count.freehand": "{count, plural, one {# drawing} other {# drawings}}",
  "inspector.multi.count.image": "{count, plural, one {# image} other {# images}}",
  "inspector.multi.count.barcode": "{count, plural, one {# barcode} other {# barcodes}}",
  "inspector.multi.textAlign": "Text align",
  "inspector.multi.alignHorizontally": "Align to each other, horizontally",
  "inspector.multi.alignVertically": "Align to each other, vertically",
  "inspector.multi.alignLeftEdges": "Align left edges",
  "inspector.multi.alignCenterEdges": "Align center edges",
  "inspector.multi.alignRightEdges": "Align right edges",
  "inspector.multi.alignTopEdges": "Align top edges",
  "inspector.multi.alignMiddles": "Align middles",
  "inspector.multi.alignBottomEdges": "Align bottom edges",
  // Spread the elements out evenly.
  "inspector.multi.distribute": "Distribute",
  "inspector.multi.horizontally": "Horizontally",
  "inspector.multi.vertically": "Vertically",
  "inspector.multi.distributeHint": "Select three or more to distribute.",
  "inspector.multi.duplicateAll": "Duplicate all",
  "inspector.multi.deleteAll": "{count, plural, one {Delete # element} other {Delete # elements}}",

  // The Layers list.
  "inspector.layers.title": "Layers",
  "inspector.layers.titleCount": "Layers ({count})",
  "inspector.layers.empty": "Nothing on the label yet.",
  "inspector.layers.listName": "Elements, top of the stack first",
  // Tag on a row whose element lies partly outside the label. Keep short.
  "inspector.layers.offLabel": "off label",
  // Tag on a layer that sits in a band of the label the printer cannot print (e.g. a DK roll's edge strip); short.
  "inspector.layers.cantPrint": "can’t print",
  // Fallback name for an element.
  "inspector.layers.element": "Element",
  "inspector.layers.alreadyTop": "{label} is already at the top",
  "inspector.layers.alreadyBottom": "{label} is already at the bottom",
  // Position 1 is the top of the stack.
  "inspector.layers.moved": "{label} moved to position {position} of {count}",
  // Kinds of element, naming rows that have no text of their own.
  "inspector.layers.kind.text": "Text",
  "inspector.layers.kind.rect": "Rectangle",
  "inspector.layers.kind.ellipse": "Ellipse",
  "inspector.layers.kind.line": "Line",
  "inspector.layers.kind.arrow": "Arrow",
  "inspector.layers.kind.freehand": "Pen stroke",
  "inspector.layers.kind.image": "Image",
  "inspector.layers.kind.barcode": "Barcode",
  "inspector.layers.kind.qr": "QR code",
  // A kind numbered when there are several: "Rectangle 2". Keep "{kind} {n}" order if possible.
  "inspector.layers.numbered": "{kind} {n}",
  "inspector.layers.wifiNamed": "Wi-Fi {ssid}",
  // A row's screen-reader name: "Text: Ship to".
  "inspector.layers.name": "{kind}: {label}",
  "inspector.layers.outside": "{name}, outside the label",
  // Spoken name of a layer in a band the printer cannot print.
  "inspector.layers.unprintable": "{name}, where the printer can’t print",

  // Hints under the reorderable Layers and Labels lists. "Reorder" and "Done"
  // are the Labels list's button ("library.panel.reorder", "library.panel.reorderDone"):
  // use the same words.
  "inspector.reorder.layersTouch": "Tap a row to select it. ↑ and ↓ move it up or down the stack.",
  "inspector.reorder.labelsTouch": "Tap Reorder to change the order.",
  "inspector.reorder.layersMouse":
    "Shift-click to add to the selection. Drag or Alt+↑/↓ to reorder.",
  "inspector.reorder.labelsMouse": "Drag, press Alt+↑ / Alt+↓, or choose Reorder.",
  // While the Labels list is in Reorder mode.
  "inspector.reorder.labelsReorderingTouch": "Tap ↑ and ↓ to move labels, then Done.",
  "inspector.reorder.labelsReorderingMouse": "Use ↑ and ↓, or drag. Done or Esc to finish.",
  // {name} is a row's name.
  "inspector.move.up": "Move {name} up",
  "inspector.move.down": "Move {name} down",

  // The canvas's right-click menu.
  "inspector.menu.name": "Selection",
  "inspector.menu.duplicate": "Duplicate",
  "inspector.menu.copy": "Copy",
  "inspector.menu.delete": "Delete",

  // Tags drawn on the canvas under an element. Keep short.
  "inspector.warning.textOverflow": "Text doesn't fit",
  "inspector.warning.inkLoss": "Mostly lost in 1-bit",

  // The label's problems, listed before printing.
  "inspector.problems.select": "Select",
  "inspector.problems.selectThem": "Select them",
  "inspector.problems.blocking":
    "{count, plural, one {A barcode would come out blank, so this label won’t print.} other {# barcodes would come out blank, so this label won’t print.}}",
  "inspector.problems.soft": "This label won’t print exactly as it looks.",
  // Sentence subjects naming one element; {text} and {value} come already in quotes.
  "inspector.problems.subject.text": "Text {text}",
  "inspector.problems.subject.emptyText": "Empty text",
  "inspector.problems.subject.barcode": "Barcode {value}",
  "inspector.problems.subject.emptyBarcode": "An empty barcode",
  "inspector.problems.subject.image": "An image",
  "inspector.problems.subject.shape": "A shape",
  // {subject} is one of the subjects above; {reason} a barcode error.
  "inspector.problems.barcode": "{subject} won’t print: {reason}.",
  "inspector.problems.offLabelOne": "{subject} extends past the label and will be cut off.",
  "inspector.problems.offLabel":
    "{count, plural, one {# element extends past the label and will be cut off.} other {# elements extend past the label and will be cut off.}}",
  // On the label, but in a band the printer cannot print (a receipt's or a Brother DK label's edges).
  "inspector.problems.inBandOne":
    "{subject} sits where the printer can’t print and will be cut off.",
  "inspector.problems.inBand":
    "{count, plural, one {# element sits where the printer can’t print and will be cut off.} other {# elements sit where the printer can’t print and will be cut off.}}",
  "inspector.problems.overflowOne": "{subject} doesn’t fit its box and will be cut off.",
  "inspector.problems.overflowMany":
    "{count, plural, one {# text doesn’t fit its box and will be cut off.} other {# texts don’t fit their boxes and will be cut off.}}",
  "inspector.problems.inkOne":
    "Most of an image won’t print: its grays are lighter than the 1-bit cut-off.",
  "inspector.problems.inkMany":
    "{count, plural, one {Most of # image won’t print: its grays are lighter than the 1-bit cut-off.} other {Most of # images won’t print: their grays are lighter than the 1-bit cut-off.}}",

  // Merge-data warnings per record; {column} is a data column's name.
  "inspector.merge.empty": "“{column}” is empty",
  "inspector.merge.overflow": "“{column}” doesn’t fit its box and will be cut off",
  "inspector.merge.offLabel": "“{column}” grows past the edge of the label and will be cut off",
} satisfies Record<string, string>;
