/**
 * Telling Windows apart, and the one WebUSB failure that is Windows' doing.
 *
 * Windows binds USB printer-class interfaces to its own usbprint.sys driver,
 * and Chrome's WebUSB on Windows can only open devices bound to WinUSB. So the
 * chooser lists the printer, and then open() fails with "Access denied". No
 * setting in the browser or the app changes that: the remedies are the print
 * dialog with the vendor driver, a serial port, or a text-only queue for ZPL
 * (docs/windows.md). Swapping the driver for WinUSB (Zadig) is not one: it
 * stops the printer working with every other program.
 */

/** The parts of `navigator` that say which OS this is. */
export interface PlatformHints {
  userAgent?: string;
  /** User-Agent Client Hints (Chromium): the reliable source where it exists. */
  userAgentData?: { platform?: string } | null;
}

function currentNavigator(): PlatformHints | undefined {
  return typeof navigator === "undefined" ? undefined : (navigator as PlatformHints);
}

/** Whether this browser runs on Windows: Client Hints first, the user agent string otherwise. */
export function isWindows(nav: PlatformHints | undefined = currentNavigator()): boolean {
  const platform = nav?.userAgentData?.platform;
  if (platform) return platform === "Windows";
  return /Windows/.test(nav?.userAgent ?? "");
}

/**
 * Whether a WebUSB error is the OS refusing access to the device: Chrome's
 * SecurityError "Access denied." from open() or claimInterface().
 */
export function isAccessDenied(err: unknown): boolean {
  const name = err instanceof DOMException || err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : String(err);
  return name === "SecurityError" || /access denied/i.test(message);
}

export const WINDOWS_USB_BLOCKED =
  "Windows' printer driver is holding this printer, so the browser cannot open it over USB. " +
  "Print with the system dialog instead.";
