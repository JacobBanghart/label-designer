/**
 * What the USB setup dialog tells someone to do, kept out of the component so
 * the commands can be tested. docs/direct-usb.md is the long version and
 * gives the same steps in the same order: the quick test first, because
 * "does this work with my printer at all?" comes before installing anything.
 */

export type SetupOs = "linux" | "mac" | "windows" | "chromeos";

/** The setup steps that apply here, from the user agent; Linux when unsure. */
export function detectOs(userAgent: string): SetupOs {
  if (/CrOS/.test(userAgent)) return "chromeos";
  if (/Windows/.test(userAgent)) return "windows";
  if (/Mac OS X|Macintosh/.test(userAgent)) return "mac";
  return "linux";
}

/**
 * The quick test: for every USB printer-class interface, detach the kernel's
 * usblp driver if it holds it and let this user write to the raw device, until
 * it is replugged. It does both every time, so a run that only got halfway
 * (or a system with no usblp) still ends ready. No ids to look up, so it
 * pastes as is. It runs under sh, not the user's shell:
 * zsh reads "$USER:rw" as $USER with the :r modifier and stops on a glob
 * with no match.
 */
export const LINUX_QUICK_TEST = `sh <<'EOF'
found=
for intf in /sys/bus/usb/devices/*:*; do
  [ "$(cat "$intf/bInterfaceClass" 2>/dev/null)" = 07 ] || continue
  found=1; name=$(basename "$intf"); dev=\${name%%:*}
  [ "$(basename "$(readlink "$intf/driver")")" = usblp ] && printf %s "$name" | sudo tee /sys/bus/usb/drivers/usblp/unbind >/dev/null
  node=$(printf '/dev/bus/usb/%03d/%03d' "$(cat /sys/bus/usb/devices/$dev/busnum)" "$(cat /sys/bus/usb/devices/$dev/devnum)")
  sudo setfacl -m "u:\${USER}:rw" "$node" && echo "Ready: $dev ($node)"
done
[ -n "$found" ] || echo "No USB printer is plugged in."
EOF`;

/** The printer the guide was written against, as a placeholder. */
export const EXAMPLE_USB_ID = "09c5:0588";

/** "09c5:0588" from whatever was typed or pasted, lsusb's "ID 09c5:0588 ..." included. */
export function parseUsbId(text: string): { vendor: string; product: string } | null {
  const match = /\b([0-9a-f]{4}):([0-9a-f]{4})\b/i.exec(text);
  return match ? { vendor: match[1]!.toLowerCase(), product: match[2]!.toLowerCase() } : null;
}

/**
 * The permanent setup as one paste: write the udev rule for this printer, then
 * apply it. Matches deploy/udev/99-label-designer.rules.
 */
export function linuxPermanentSetup(id: { vendor: string; product: string }): string {
  const match = `ATTRS{idVendor}=="${id.vendor}", ATTRS{idProduct}=="${id.product}"`;
  // One line per rule, as in the shipped file: every udev version reads that.
  return `sudo tee /etc/udev/rules.d/99-label-designer.rules >/dev/null <<'EOF'
# Detach the printer from usblp so a browser can claim the interface.
ACTION=="add|bind", SUBSYSTEM=="usb", DEVTYPE=="usb_interface", DRIVERS=="usblp", ${match}, RUN+="/bin/sh -c 'echo -n %k > /sys/bus/usb/drivers/usblp/unbind'"
# Let the logged-in user open the raw device.
SUBSYSTEM=="usb", DEVTYPE=="usb_device", ${match}, TAG+="uaccess"
EOF
sudo udevadm control --reload-rules
sudo udevadm trigger --subsystem-match=usb`;
}
