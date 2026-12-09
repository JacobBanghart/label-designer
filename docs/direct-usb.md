# Direct USB printing

Print straight to a thermal printer over WebUSB, with no print dialog, no CUPS,
and no vendor driver.

This exists because every printing bug this project hit lived in a layer between
the app and the printer: the browser's paper-size handling, CUPS's filters, and
a vendor driver that silently rotated 2×1 media 180° with no way for a web page
to correct it. Talking to the printer directly removes all of them.

## Does my printer work?

If it speaks **TSPL** (TSC Printer Language), yes. That covers TSC printers and
the many rebadges of them — including the Rollo this was developed against.

Check without installing anything:

```sh
strings /usr/lib/cups/filter/rastertoYOURPRINTER | grep -E "^(SIZE|BITMAP|PRINT|DENSITY)"
```

If you see `SIZE`, `BITMAP`, `DENSITY` and `PRINT`, it is TSPL and this will work.
That is exactly how support here was established — by reading what the vendor's
own filter emits, rather than trusting a datasheet.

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

Release the printer until it is next unplugged, with nothing installed. This
works for any printer the `usblp` driver holds, so there are no ids to look up:

```sh
for intf in /sys/bus/usb/drivers/usblp/*:*; do
  [ -e "$intf" ] || { echo "No printer is held by usblp."; break; }
  dev=$(basename "$intf"); dev=${dev%%:*}
  echo -n "$(basename "$intf")" | sudo tee /sys/bus/usb/drivers/usblp/unbind >/dev/null
  node=$(printf '/dev/bus/usb/%03d/%03d' "$(cat /sys/bus/usb/devices/$dev/busnum)" "$(cat /sys/bus/usb/devices/$dev/devnum)")
  sudo setfacl -m "u:$USER:rw" "$node" && echo "Released $dev ($node)"
done
```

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
WinUSB-bound device. Replacing the driver with Zadig works but breaks normal
printing, so on Windows the print dialog is the better route.

## Using it

1. Press **USB** in the toolbar, beside Print, follow the steps for your
   computer, and press **Connect printer**.
2. Pick your printer in the browser's chooser.
3. The Print button becomes **Print (USB)** and sends straight to the device.
   The arrow beside it has **Print with the system dialog**, for a print that
   should go to another printer.

Settings appear once connected, and are the ones the driver used to hide:

| Setting        | What it does                                         |
| -------------- | ---------------------------------------------------- |
| **Darkness**   | Burn intensity, 0–15                                 |
| **Speed**      | Feed speed, 1–8                                      |
| **Direction**  | Flip 180°, for stock that prints upside down         |
| **Offset X/Y** | Nudge the whole label; 13 dots ≈ 1/16″ at 203 DPI    |
| **Label gap**  | Millimetres between die-cut labels; 0 for continuous |

They are stored per browser, not per label, because they describe your hardware.

## If it fails to connect

_"Could not claim the printer"_ has **two** causes that produce the identical
error, and it is worth checking both:

1. `usblp` still holds the interface — confirm `/dev/usb/lp*` is gone.
2. You cannot write to `/dev/bus/usb/<bus>/<dev>` — it is `root:lp` mode 0664 by
   default, so without the `uaccess` rule a normal user gets read-only access
   and the claim fails exactly as if the driver were still attached.

_No printer in the chooser_ means the browser sees no printer-class device.
Check `lsusb`, and that you are using Chrome or Edge.
