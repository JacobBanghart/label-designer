/**
 * What the Printer tab says about direct USB where it cannot work.
 *
 * Phones and browsers without WebUSB have no use for the desktop setup steps
 * (detaching the kernel driver and so on), so they get one line pointing at
 * the route that does work.
 */

export const NO_WEBUSB_NOTICE =
  "Direct USB printing needs Chrome or Edge on a computer; use Print instead.";

/** The notice to show in place of the USB section, or null when WebUSB exists. */
export function directUsbNotice(nav: object | undefined): string | null {
  return nav && "usb" in nav && (nav as { usb?: unknown }).usb ? null : NO_WEBUSB_NOTICE;
}
