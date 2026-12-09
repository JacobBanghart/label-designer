# Printing from Windows

**Short version:** press **Print**, pick your label printer, and set the paper
size in the printer's driver. Direct USB printing, which skips the dialog on
Linux and macOS, does not work on Windows for most label printers, and no
setting in the app or the browser changes that. Two alternatives skip the
dialog for some printers: a **serial port**, and for Zebra (ZPL) printers a
**Generic / Text Only** print queue.

> **What has been tested.** Nobody working on this has a Windows machine with a
> label printer, or a Zebra printer at all. Everything on this page is verified
> in software only: the print page's size and settings in Chrome, the serial
> transport against a simulated port, and the text queue's ZPL through the
> [Labelary](https://labelary.com/) ZPL renderer. If you print from Windows with
> any of these, please open an issue saying how it went.

## Why direct USB fails on Windows

Windows gives every USB printer to its own printer driver (`usbprint.sys`).
Chrome and Edge can only open USB devices that use Microsoft's generic WinUSB
driver, so the printer appears in the browser's chooser and then fails to open
with **"Access denied"**. The app spots that and shows the options below rather
than the error.

**Don't swap the driver with Zadig.** Replacing the printer's driver with WinUSB
makes direct USB work, but Windows and every other program stop being able to
print to it until the swap is undone in Device Manager, and Windows sometimes
puts the old driver back by itself after a reboot or replug. This project does
not recommend it.

## 1. The print dialog (recommended)

This works for every printer that has a Windows driver, which is nearly all of
them (Rollo, Zebra, TSC, Brother, DYMO and so on).

1. Install the printer's Windows driver from its maker.
2. In the driver, set the paper size to your label: **Settings › Bluetooth &
   devices › Printers & scanners › your printer › Printing preferences**. Chrome
   can only offer sizes the driver lists, so a 4 × 6 in label needs a 4 × 6 in
   (or 100 × 150 mm) paper size there. Most label drivers have the common sizes
   and let you add a custom one.
3. Press **Print** in the app, pick the printer, choose that paper size, and
   leave **Scale** at 100% (never "Fit to page").

The page the app prints is exactly the label: its page size is the label's
size, with no margin (which also leaves Chrome no room for its date and URL
header and footer), and the 1-bit image is never smoothed, so the driver gets
the printer's own dots. The **ⓘ** beside Print shows the same checklist, with
the label's size filled in.

## 2. A serial port

Some printers appear to the computer as a **serial (COM) port** rather than as a
printer:

- printers with a USB serial (CDC-ACM) interface, which Windows sets up by
  itself;
- Bluetooth printers paired as a serial port;
- printers whose maker installs a "virtual COM port" driver (Epson's TM Virtual
  Port Driver, for example).

For these, connect over **Serial**: in the USB dialog (the **USB** button beside
Print) or the **Printer** tab. Pick the port in the browser's chooser and Print
sends labels straight to it, in TSPL, ZPL or ESC/POS, with the same per-printer
settings as USB (language, darkness, direction, offsets). Chrome or Edge, on any
operating system, not just Windows.

- **Baud rate** defaults to 9600, the factory setting of most serial printers;
  9600 to 115200 are offered. **Flow control** can be None or Hardware
  (RTS/CTS). Both only matter on a real RS-232 line; USB and Bluetooth ports
  ignore them. Both are remembered per port.
- The browser gives no port name such as `COM3`, only the USB ids of the port's
  adapter, so the app shows it as e.g. "USB serial 1a86:7523".
- The port is opened for each print and closed afterwards. If it is in use by
  another program, the app says so. A vendor's own setup may also have created a
  Windows printer on that COM port, which can hold it; close or remove that
  printer if so.

**Tested:** against a simulated port, the bytes sent are identical to what the
USB path sends for the same printer settings, in all three languages. **Not
tested on a real serial printer.**

## 3. Zebra and other ZPL printers: a "Generic / Text Only" queue

> **Untested on a printer.** This is offered as an experiment and is off unless
> you turn it on.

Windows has a built-in driver, **Generic / Text Only**, that passes text to the
printer unchanged. When Chrome prints to a text-only driver it sends the page's
_text_ rather than a picture of it. So the app can print a page whose text is
the label's ZPL, and the printer receives ZPL, with no driver in the way. A
second print queue does this on the same USB port as your normal Zebra queue,
which keeps working.

ZPL only: TSPL and ESC/POS send their images as binary data, which a text path
cannot carry. It does not help a Rollo or other TSPL printer.

### Set it up (once, about two minutes)

1. **Add a printer by hand.** Settings › Bluetooth & devices › Printers &
   scanners › Add device › _Add manually_, then _Add a local printer or network
   printer with manual settings_.
2. **Use the printer's existing USB port.** Choose _Use an existing port_ and
   pick the one your Zebra's normal queue uses, such as `USB001` (shown in that
   printer's Printer properties › Ports).
3. **Pick the Generic / Text Only driver.** Manufacturer _Generic_, printer
   _Generic / Text Only_.
4. **Name it** something like _Zebra RAW_. Don't share it or make it the
   default.

Then in the app's **Printer** tab, under _Zebra on Windows: text queue_, turn on
**Print ZPL through the text queue**, and set darkness, speed, direction and
offsets as for any ZPL printer. Print now opens the dialog with the label as
ZPL text: pick _Zebra RAW_. Picking any other printer prints pages of code. The
arrow beside Print still has **Print with the system dialog** for an ordinary
print. This section is only shown on Windows.

### How the text is made safe

The text queue gets the same ZPL as direct USB, with the same settings, except
for how the bitmap is written:

- **Plain hex, uncompressed:** only `0-9` and `A-F` in the bitmap, and plain
  ASCII elsewhere, so no Windows code page can change a character. (Direct USB
  uses ZPL's run-length compression; that is ASCII too, but this keeps the data
  as simple as it can be.)
- **Short lines:** Chrome adds CR LF wherever the text starts a new line on the
  page. ZPL ignores CR and LF.
- **Bands that never break across pages:** the bitmap is cut into bands of 32
  rows, each its own `^FO`/`^GF` field, and the page is never allowed to break
  inside one. If the driver sends a form feed at the end of a page, it lands
  between two complete fields, not inside bitmap data.

**Tested:** the text, with CR LF line ends and a form feed inserted between
_every_ pair of blocks, renders through Labelary dot for dot the same as the
app's raster (2 × 1 and 4 × 6 labels, Flipped, and offsets);
`bun scripts/labelary-zpl-check.ts` repeats that. In Chrome, a 4 × 6 label's
text page is about ten Letter pages long.

### Risks, until someone tries it on a printer

- **That Chrome really sends text.** Chromium's code switches to text-only
  output for drivers that report themselves as character-stream devices, which
  Generic / Text Only does, and PDFium then sends each run of text to the driver
  ([Chromium](https://chromium.googlesource.com/chromium/src/+/main/printing/print_settings_initializer_win.cc),
  [PDFium](https://pdfium.googlesource.com/pdfium/+/HEAD/core/fxge/win32/ctext_only_printer_driver.cpp)).
  Its comments mention label printers using exactly this driver. An older
  report said Chrome printed such pages as an image instead; it predates or
  contradicts that code.
- **Form feeds.** The driver may send a form feed after each page; whether a
  Zebra ignores one between fields is not confirmed. Labelary does.
- **Code page.** Generic / Text Only translates text through the system code
  page. Plain ASCII is the same in all of them, but it has not been seen on a
  printer.
- **Size.** A 4 × 6 label is about 250 KB of text, a lot for a text print job.
  How Chrome and the spooler handle it is untested.
- **The wrong printer.** Picking a normal printer prints the code as text.

Zebra documents printing a ZPL file through a Generic / Text Only printer
([Zebra](https://supportcommunity.zebra.com/articles/en_US/Knowledge/Print-a-zpl-file-using-the-Generic-Text-Printer)),
and QZ describes setting up such a queue
([QZ](https://github.com/qzind/tray/wiki/Setting-Up-A-Raw-Printer-in-Windows)).

## Other routes (not built in)

- **Zebra Browser Print:** Zebra's own local app sends ZPL from web pages to
  Zebra printers through their installed driver. Zebra printers only.
- **QZ Tray:** a local app that can send raw data to any printer. Silent printing
  needs a paid signing certificate.

Both need something installed on each computer, which is why neither is the
default here.
