/**
 * The paired USB printer, shared by everything that shows or changes it: the
 * toolbar's USB button and its setup dialog, the Printer tab, and Print.
 *
 * It used to live inside the Printer tab's panel, which is how Connect printer
 * ended up three scrolls deep in a sidebar tab. One owner means the toolbar
 * and the tab can never disagree about which printer is connected.
 */

import { useCallback, useEffect, useState } from "react";

import { forgetDevice, requestDevice, watchGrantedDevice } from "../transports/webusb/index.ts";
import { directUsbNotice, isPhone } from "./directUsbNotice.ts";

export interface UsbPrinter {
  /**
   * Why direct USB cannot work here (a phone, a browser without WebUSB), or
   * null when it can.
   */
  notice: string | null;
  /** The printer this site may use, plugged in; null when there is none. */
  device: USBDevice | null;
  /** Why the last connect failed, in words for the user. */
  error: string | null;
  /** Opens the browser's printer chooser. Must run from a click. */
  connect: () => Promise<boolean>;
  /** Revokes access. Resolves to the printer's name, or null if that failed. */
  forget: () => Promise<string | null>;
  clearError: () => void;
}

export function useUsbPrinter(): UsbPrinter {
  const [device, setDevice] = useState<USBDevice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const notice = directUsbNotice(
    typeof navigator === "undefined" ? undefined : navigator,
    isPhone(),
  );

  // Known from page load, and following the cable: Print must not keep aiming
  // at a printer that has been unplugged.
  useEffect(() => watchGrantedDevice(setDevice), []);

  const connect = useCallback(async () => {
    setError(null);
    try {
      const picked = await requestDevice();
      if (picked) setDevice(picked);
      return picked !== null;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    }
  }, []);

  const forget = useCallback(async () => {
    if (!device) return null;
    const name = device.productName ?? "the printer";
    if (!(await forgetDevice(device))) {
      setError(`Could not forget ${name}.`);
      return null;
    }
    setError(null);
    setDevice(null);
    return name;
  }, [device]);

  const clearError = useCallback(() => setError(null), []);

  return { notice, device, error, connect, forget, clearError };
}
