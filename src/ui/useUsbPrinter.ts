/**
 * The paired USB printer, shared by everything that shows or changes it: the
 * toolbar's USB button and its setup dialog, the Printer tab, and Print.
 *
 * It used to live inside the Printer tab's panel, which is how Connect printer
 * ended up three scrolls deep in a sidebar tab. One owner means the toolbar
 * and the tab can never disagree about which printer is connected.
 */

import { useCallback, useEffect, useRef, useState } from "react";

import {
  forgetDevice,
  probeDevice,
  requestDevice,
  watchGrantedDevice,
} from "../transports/webusb/index.ts";
import { t } from "../i18n/index.ts";
import { countAction } from "../site/usageStats.ts";
import { isAccessDenied, isWindows, windowsUsbBlocked } from "../transports/webusb/windows.ts";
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
  /**
   * The last connect picked a printer Windows' own driver holds, so the
   * browser cannot open it: show the Windows options, not a bare error.
   */
  blocked: boolean;
  /** Opens the browser's printer chooser. Must run from a click. */
  connect: () => Promise<boolean>;
  /** Revokes access. Resolves to the printer's name, or null if that failed. */
  forget: () => Promise<string | null>;
  clearError: () => void;
}

/**
 * `onConnected` hears of a printer picked in the chooser (not one already
 * granted at page load): the printer stats' printer_connected.
 */
export function useUsbPrinter(onConnected?: (device: USBDevice) => void): UsbPrinter {
  const [device, setDevice] = useState<USBDevice | null>(null);
  const connected = useRef(onConnected);
  connected.current = onConnected;
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const notice = directUsbNotice(
    typeof navigator === "undefined" ? undefined : navigator,
    isPhone(),
  );

  // Known from page load, and following the cable: Print must not keep aiming
  // at a printer that has been unplugged.
  useEffect(() => watchGrantedDevice(setDevice), []);

  const connect = useCallback(async () => {
    setError(null);
    setBlocked(false);
    countAction("printer_picker_opened");
    try {
      const picked = await requestDevice();
      if (!picked) {
        countAction("printer_picker_cancelled");
        return false;
      }
      /*
       * On Windows the chooser lists printers the browser can never open, so
       * find out now rather than at the first print, and do not keep one
       * that cannot work: Print would keep aiming at it. Elsewhere connect
       * is unchanged, and a printer the OS still holds is explained when
       * printing.
       */
      if (isWindows() && isAccessDenied(await probeDevice(picked))) {
        await forgetDevice(picked);
        setBlocked(true);
        setError(windowsUsbBlocked());
        return false;
      }
      setDevice(picked);
      connected.current?.(picked);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    }
  }, []);

  const forget = useCallback(async () => {
    if (!device) return null;
    const name = device.productName ?? t("print.transport.thePrinter");
    if (!(await forgetDevice(device))) {
      setError(t("print.transport.forgetFailed", { name }));
      return null;
    }
    setError(null);
    setDevice(null);
    return name;
  }, [device]);

  const clearError = useCallback(() => {
    setError(null);
    setBlocked(false);
  }, []);

  return { notice, device, error, blocked, connect, forget, clearError };
}
