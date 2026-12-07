/**
 * What the Printer tab says about direct USB where it cannot work.
 *
 * Phones and browsers without WebUSB have no use for the desktop setup steps
 * (detaching the kernel driver and so on), so they get one line pointing at
 * the route that does work.
 */

export const NO_WEBUSB_NOTICE =
  "Direct USB printing needs Chrome or Edge on a computer; use Print instead.";

export const PHONE_USB_NOTICE = "Direct USB printing needs a computer; use Print or export a PDF.";

/**
 * A phone: a finger for a pointer on a small screen.
 *
 * Android Chrome has navigator.usb, so WebUSB being there does not mean the
 * desktop steps apply: nobody detaches a kernel driver on their phone.
 */
export const PHONE_QUERY = "(pointer: coarse) and (max-width: 720px)";

/**
 * The notice to show in place of the USB section, or null when the setup steps
 * apply: WebUSB exists and this is not a phone.
 */
export function directUsbNotice(nav: object | undefined, phone = false): string | null {
  if (phone) return PHONE_USB_NOTICE;
  return nav && "usb" in nav && (nav as { usb?: unknown }).usb ? null : NO_WEBUSB_NOTICE;
}

/** Whether this browser is on a phone, by PHONE_QUERY. False outside a browser. */
export function isPhone(): boolean {
  return typeof window !== "undefined" && window.matchMedia?.(PHONE_QUERY).matches === true;
}
