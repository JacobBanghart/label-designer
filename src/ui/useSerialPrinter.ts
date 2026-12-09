/**
 * The serial-port printer, shared by the setup dialog, the Printer tab and
 * Print, as useUsbPrinter is for USB. Absent (supported: false) where the
 * browser has no Web Serial, and then nothing about serial is shown.
 */

import { useCallback, useEffect, useState } from "react";

import {
  forgetPort,
  isWebSerialSupported,
  portName,
  requestPort,
  watchGrantedPort,
  type SerialPortLike,
} from "../transports/webserial/index.ts";

export interface SerialPrinter {
  supported: boolean;
  /** The port Print goes to, when one is picked and present. */
  port: SerialPortLike | null;
  /** The port's name for the user (Web Serial gives no "COM3"). */
  name: string | null;
  error: string | null;
  /** Opens the browser's port chooser. Must run from a click. */
  connect: () => Promise<boolean>;
  /** Stops printing to the port. */
  disconnect: () => Promise<void>;
  clearError: () => void;
}

export function useSerialPrinter(): SerialPrinter {
  const [port, setPort] = useState<SerialPortLike | null>(null);
  const [error, setError] = useState<string | null>(null);
  const supported = isWebSerialSupported();

  useEffect(() => watchGrantedPort(setPort), []);

  const connect = useCallback(async () => {
    setError(null);
    try {
      const picked = await requestPort();
      if (picked) setPort(picked);
      return picked !== null;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    }
  }, []);

  const disconnect = useCallback(async () => {
    if (port) await forgetPort(port);
    setPort(null);
    setError(null);
  }, [port]);

  const clearError = useCallback(() => setError(null), []);

  return {
    supported,
    port,
    name: port ? portName(port) : null,
    error,
    connect,
    disconnect,
    clearError,
  };
}
