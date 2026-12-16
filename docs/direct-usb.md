# Direct USB printing

Print straight to a thermal printer over WebUSB, with no print dialog, no CUPS,
and no vendor driver.

This exists because every printing bug this project hit lived in a layer between
the app and the printer: the browser's paper-size handling, CUPS's filters, and
a vendor driver that silently rotated 2×1 media 180° with no way for a web page
to correct it. Talking to the printer directly removes all of them.

## Does my printer work?

Three printer languages are supported. Pick yours in the **Printer** tab once
connected; the app suggests one, and remembers your choice for each printer.

| Language    | Printers                                         | Status                                                 |
| ----------- | ------------------------------------------------ | ------------------------------------------------------ |
| **TSPL**    | TSC and its many rebadges, including the Rollo   | Tested on a printer                                    |
| **ZPL**     | Zebra, and printers with ZPL emulation           | Verified in software, not yet on a printer (see below) |
| **ESC/POS** | 80 mm and 58 mm receipt printers, branded or not | Verified in software, not yet on a printer (see below) |

The suggestion comes from the printer's USB vendor id: Zebra suggests ZPL;
Epson, Bixolon, Citizen and the chip vendors behind unbranded receipt
printers suggest ESC/POS. For any other printer, a label on receipt stock
(80 mm or 58 mm wide) suggests ESC/POS, and everything else TSPL.

Star receipt printers default to Star's own command modes; switch one to its
ESC/POS emulation (Star's configuration utility) before picking ESC/POS here.
Epson TM printers in their default "vendor" USB mode are offered in the
printer chooser too.

### TSPL

If it speaks **TSPL** (TSC Printer Language), it works. Check without
installing anything:

```sh
strings /usr/lib/cups/filter/rastertoYOURPRINTER | grep -E "^(SIZE|BITMAP|PRINT|DENSITY)"
```

If you see `SIZE`, `BITMAP`, `DENSITY` and `PRINT`, it is TSPL and this will work.
That is exactly how support here was established — by reading what the vendor's
own filter emits, rather than trusting a datasheet.

### ZPL

Zebra desktop and industrial printers, and the many others that offer ZPL
emulation (often a setting on the printer). The label goes as one bitmap
(`^GFA`), so fonts and barcodes print exactly as previewed. Settings: darkness
0–30 (`~SD`), speed in inches per second (`^PR`), direction (`^PO`), and
offsets. The label gap is not set here: the printer's own media calibration
handles it.

The offsets are applied to the bitmap itself rather than through label shift
and label top (`^LS`, `^LT`, which are sent as 0). A field cannot start left of
or above the label's origin, so those commands could only ever move a full-size
bitmap right or down; `^LT` stops at ±120 dots; and Zebra's `^PO` page says
`^LS` and `^LT` are "affected differently" by `^POI` without saying how.

**Not yet tested on a Zebra.** The output has been rendered through the
[Labelary](https://labelary.com/) ZPL viewer and matches the app's raster dot
for dot, including Flipped, the offsets in every direction, and both
together; `bun scripts/labelary-zpl-check.ts` repeats the check. If you print
with it, please open an issue saying how it went.

### ESC/POS

Receipt printers. Use the **80 mm** or **58 mm** receipt stock. The printhead is
narrower than the paper — 72 mm (576 dots) on 80 mm rolls and 48 mm (384 dots)
on 58 mm — and only that centre strip is sent, at exactly the printhead's
width. Receipt paper is continuous: each receipt is as long as the label, then
the printer cuts (or feeds, for printers with a tear bar). A label wider than the
printhead loses its sides, so the Printer tab warns when that will happen. Darkness and speed
are not standard in ESC/POS, so they are left to the printer.

**Not yet tested on a receipt printer.** The byte stream is decoded back into
an image in the tests and matches the raster exactly, and an independent
ESC/POS parser ([escpos-tools](https://github.com/receipt-print-hq/escpos-tools))
rebuilt the same image from it. If you print with it,
please open an issue saying how it went.

Some receipt printers present themselves as a vendor-specific USB device rather
than a printer; those do not appear in the chooser yet.

Browser support is **Chrome or Edge**. Firefox and Safari do not implement
WebUSB, and there is no polyfill; those browsers get the print dialog instead.

## Linux: release the printer from the kernel

This is the one real cost. The kernel's `usblp` module claims printer-class
devices, and a browser cannot claim an interface the OS is holding.

**This does not take the printer away from CUPS.** Modern CUPS reaches USB
printers through libusb and detaches the kernel driver itself when it needs to,
so `lp` and the system print dialog keep working. Verified by running the CUPS
USB backend with `usblp` unbound: it still enumerates the printer.

What you cannot do is use both _at the same instant_ — whichever side claims the
USB interface first holds it until it releases. Both release when done, so
alternating between direct printing and the print dialog is fine.

### Just testing?

Make the printer usable until it is next unplugged, with nothing installed.
This works for any USB printer, so there are no ids to look up:

```sh
sh <<'EOF'
found=
for intf in /sys/bus/usb/devices/*:*; do
  [ "$(cat "$intf/bInterfaceClass" 2>/dev/null)" = 07 ] || continue
  found=1; name=$(basename "$intf"); dev=${name%%:*}
  [ "$(basename "$(readlink "$intf/driver")")" = usblp ] && printf %s "$name" | sudo tee /sys/bus/usb/drivers/usblp/unbind >/dev/null
  node=$(printf '/dev/bus/usb/%03d/%03d' "$(cat /sys/bus/usb/devices/$dev/busnum)" "$(cat /sys/bus/usb/devices/$dev/devnum)")
  sudo setfacl -m "u:${USER}:rw" "$node" && echo "Ready: $dev ($node)"
done
[ -n "$found" ] || echo "No USB printer is plugged in."
EOF
```

It runs under `sh`, so it pastes the same into bash or zsh.

It does the two things described under the permanent setup below, once:
detaches the driver and lets you write to the raw device. Both revert on
replug. The app's **USB** button (beside Print) shows the same command with a
Copy button.

### Permanent setup

Find your printer's ids:

```sh
lsusb | grep -i printer
# Bus 003 Device 004: ID 09c5:0588 Memory Corp. Printer
```

Two things have to be true: `usblp` must not hold the interface, **and** your
user must be able to open the raw device. The second one is easy to miss — the
node is `root:lp` mode 0664, so a normal user gets read-only access and the
browser fails to claim it with the same error as if the driver still held it.

A working rule ships in [`deploy/udev/99-label-designer.rules`](../deploy/udev/99-label-designer.rules).
Change the two ids to match your printer, then install it:

```sh
sudo install -m 0644 deploy/udev/99-label-designer.rules /etc/udev/rules.d/
sudo udevadm control --reload-rules
sudo udevadm trigger --subsystem-match=usb
```

Unplug and replug the printer to confirm it applies from a cold start.

For reference, that file contains:

```udev
# Detach the printer from usblp so a browser can claim the interface.
ACTION=="add|bind", SUBSYSTEM=="usb", DEVTYPE=="usb_interface", DRIVERS=="usblp", \
  ATTRS{idVendor}=="09c5", ATTRS{idProduct}=="0588", \
  RUN+="/bin/sh -c 'echo -n %k > /sys/bus/usb/drivers/usblp/unbind'"

# Grant the logged-in user access to the raw device.
# uaccess uses a systemd ACL, so it needs no group membership and no re-login.
# Do NOT use GROUP="plugdev" -- that group does not exist on many distros
# (Arch among them), and the rule silently does nothing.
SUBSYSTEM=="usb", DEVTYPE=="usb_device", \
  ATTRS{idVendor}=="09c5", ATTRS{idProduct}=="0588", TAG+="uaccess"
```

Then reload and replug the printer:

```sh
sudo udevadm control --reload-rules
sudo udevadm trigger
```

Verify both conditions:

```sh
# 1. no kernel driver on the interface
cat /sys/bus/usb/devices/3-1:1.0/driver 2>/dev/null || echo "released"

# 2. you can write to the raw node
node=$(lsusb -d 09c5:0588 | awk '{printf "/dev/bus/usb/%s/%s", $2, substr($4,1,3)}')
[ -w "$node" ] && echo "writable" || echo "NOT writable"
```

## macOS and Windows

**macOS** usually allows claiming a printer interface without extra setup, but
this has not been tested.

**Windows** binds printer-class devices to `usbprint.sys`, and WebUSB needs a
WinUSB-bound device, so opening the printer fails with "Access denied". The app
recognises that and shows the Windows options instead. Replacing the driver
with Zadig works but breaks normal printing, so it is not recommended. Use the
print dialog with the printer's driver, a serial port where the printer has
one, or, for ZPL printers, a Generic / Text Only queue: see
[windows.md](windows.md).

## Serial ports

Printers that appear as a serial (COM) port (USB serial, Bluetooth, or a
vendor's virtual COM port) can be connected over **Serial** instead, from the
USB dialog or the Printer tab, on any operating system. Same languages and
settings as USB, plus baud rate (9600 by default) and flow control. Chrome or
Edge only. See [windows.md](windows.md#2-a-serial-port).

## Using it

1. Press **USB** in the toolbar, beside Print, follow the steps for your
   computer, and press **Connect printer**.
2. Pick your printer in the browser's chooser.
3. The Print button becomes **Print (USB)** and sends straight to the device.
   The arrow beside it has **Print with the system dialog**, for a print that
   should go to another printer.

Settings appear once connected, and are the ones the driver used to hide.
Only the ones your printer's language supports are shown:

| Setting         | What it does                                         | TSPL | ZPL  | ESC/POS |
| --------------- | ---------------------------------------------------- | ---- | ---- | ------- |
| **Darkness**    | Burn intensity                                       | 0–15 | 0–30 |         |
| **Speed**       | Feed speed                                           | 1–8  | in/s |         |
| **Direction**   | Flip 180°, for stock that prints upside down         | ✓    | ✓    |         |
| **Offset X/Y**  | Nudge the whole label; 13 dots ≈ 1/16″ at 203 DPI    | ✓    | ✓    |         |
| **Label gap**   | Millimetres between die-cut labels; 0 for continuous | ✓    |      |         |
| **Paper width** | 80 mm or 58 mm roll, which sets the printhead width  |      |      | ✓       |
| **After each**  | Cut, or feed a few lines to the tear bar             |      |      | ✓       |

They are stored per printer in this browser, not per label, because they
describe your hardware.

**Offsets and Flipped together.** The offset is in the label's own frame, as
you read the printed label: +X moves the content right and +Y moves it down,
Normal or Flipped. Under the printhead that is the opposite direction once
Flipped, because the whole label is turned after the offset is applied. This
is how TSPL works (its reference point turns with `DIRECTION`, per TSC's
programming manual), and how Zebra describes `^POI` ("inverts the x,y
coordinates; all image placement is relative to these inverted coordinates");
the Labelary check confirms the ZPL output. It has not been confirmed on a
Zebra. If you calibrate an offset and then switch direction, check it again.

## If it fails to connect

_"Could not claim the printer"_ has **two** causes that produce the identical
error, and it is worth checking both:

1. `usblp` still holds the interface — confirm `/dev/usb/lp*` is gone.
2. You cannot write to `/dev/bus/usb/<bus>/<dev>` — it is `root:lp` mode 0664 by
   default, so without the `uaccess` rule a normal user gets read-only access
   and the claim fails exactly as if the driver were still attached.

_No printer in the chooser_ means the browser sees no printer-class device.
Check `lsusb`, and that you are using Chrome or Edge.
