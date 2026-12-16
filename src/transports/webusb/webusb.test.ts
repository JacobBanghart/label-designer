import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { requestDeviceError, watchGrantedDevice } from "./index.ts";

/** A stand-in for navigator.usb: granted devices plus connect/disconnect events. */
class FakeUsb extends EventTarget {
  devices: unknown[] = [];
  getDevices() {
    return Promise.resolve(this.devices);
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("watchGrantedDevice", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports a printer granted in an earlier session straight away", async () => {
    const usb = new FakeUsb();
    usb.devices = [{ productName: "printer" }];
    vi.stubGlobal("navigator", { usb });

    const seen: boolean[] = [];
    const stop = watchGrantedDevice((device) => seen.push(device !== null));
    await flush();
    expect(seen).toEqual([true]);
    stop();
  });

  it("follows the printer being unplugged and plugged back in", async () => {
    const usb = new FakeUsb();
    usb.devices = [{}];
    vi.stubGlobal("navigator", { usb });

    const seen: boolean[] = [];
    const stop = watchGrantedDevice((device) => seen.push(device !== null));
    await flush();

    usb.devices = [];
    usb.dispatchEvent(new Event("disconnect"));
    await flush();
    usb.devices = [{}];
    usb.dispatchEvent(new Event("connect"));
    await flush();
    expect(seen).toEqual([true, false, true]);

    stop();
    usb.devices = [];
    usb.dispatchEvent(new Event("disconnect"));
    await flush();
    expect(seen).toEqual([true, false, true]);
  });

  it("does nothing where WebUSB does not exist", async () => {
    vi.stubGlobal("navigator", {});
    const seen: boolean[] = [];
    watchGrantedDevice((device) => seen.push(device !== null))();
    await flush();
    expect(seen).toEqual([]);
  });
});

describe("requestDeviceError", () => {
  const dom = (message: string, name: string) => new DOMException(message, name);

  // Closing the chooser without picking is the only silent outcome.
  it("is silent when the user closes the chooser", () => {
    expect(requestDeviceError(dom("No device selected.", "NotFoundError"))).toBeNull();
    expect(requestDeviceError(dom("", "NotFoundError"))).toBeNull();
  });

  it("names the cause of every other failure", () => {
    expect(requestDeviceError(dom("No compatible devices.", "NotFoundError"))).toMatch(
      /^No compatible printer found/,
    );
    expect(requestDeviceError(dom("Access denied.", "SecurityError"))).toMatch(
      /blocked USB access.*site settings/,
    );
    expect(requestDeviceError(dom("Not allowed.", "NotAllowedError"))).toMatch(/blocked USB/);
    expect(requestDeviceError(dom("Unable to claim interface.", "InvalidStateError"))).toMatch(
      /in use by another program/,
    );
    expect(requestDeviceError(new Error("Device busy"))).toMatch(/in use/);
    expect(requestDeviceError(new Error("Something odd"))).toBe(
      "Could not connect to the printer: Something odd",
    );
  });
});

describe("getGrantedDevice", () => {
  it("prefers the printer picked last over the first one granted", async () => {
    const { getGrantedDevice, requestDevice } = await import("./index.ts");
    const a = { vendorId: 0x09c5, productId: 0x0588, serialNumber: "A" };
    const b = { vendorId: 0x04b8, productId: 0x0202, serialNumber: "B" };
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    const usb = {
      getDevices: async () => [a, b],
      requestDevice: async () => b,
      addEventListener() {},
      removeEventListener() {},
    };
    vi.stubGlobal("navigator", { usb });
    try {
      expect(await getGrantedDevice()).toBe(a);
      await requestDevice();
      expect(await getGrantedDevice()).toBe(b);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Windows", () => {
  it("is told apart by Client Hints first, the user agent string otherwise", async () => {
    const { isWindows } = await import("./windows.ts");
    const win = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130";
    const linux = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130";
    expect(isWindows({ userAgent: win })).toBe(true);
    expect(isWindows({ userAgent: linux })).toBe(false);
    expect(isWindows({ userAgent: linux, userAgentData: { platform: "Windows" } })).toBe(true);
    expect(isWindows({ userAgent: win, userAgentData: { platform: "macOS" } })).toBe(false);
    expect(isWindows({ userAgent: win, userAgentData: { platform: "" } })).toBe(true);
    expect(isWindows(undefined)).toBe(false);
  });

  /** A printer whose open() fails the way Chrome's does on Windows. */
  function deniedDevice(): USBDevice {
    return {
      opened: false,
      configuration: null,
      configurations: [
        {
          interfaces: [
            {
              interfaceNumber: 0,
              alternates: [
                {
                  interfaceClass: 0x07,
                  endpoints: [{ direction: "out", type: "bulk", endpointNumber: 1 }],
                },
              ],
            },
          ],
        },
      ],
      open: async () => {
        throw new DOMException("Access denied.", "SecurityError");
      },
      close: async () => {},
      releaseInterface: async () => {},
    } as unknown as USBDevice;
  }

  it("reports Windows' Access denied as Windows' doing, with its own remedy", async () => {
    const { sendToDevice } = await import("./index.ts");
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" });
    const result = await sendToDevice(deniedDevice(), new Uint8Array([1]));
    expect(result).toMatchObject({ ok: false, reason: "access-denied" });
    expect(result.message).toMatch(/Windows/);
    expect(result.message).not.toMatch(/usblp/);
    vi.unstubAllGlobals();
  });

  it("says to reload when the browser's handle to the printer died", async () => {
    const { sendToDevice } = await import("./index.ts");
    const stale = Object.assign(deniedDevice(), {
      open: async () => {
        throw new DOMException("The device was disconnected.", "NotFoundError");
      },
    });
    const result = await sendToDevice(stale, new Uint8Array([1]));
    expect(result).toMatchObject({ ok: false, reason: "stale-device", code: "device_error" });
    expect(result.message).toMatch(/lost its connection/);
  });

  it("keeps the Linux advice on Linux", async () => {
    const { sendToDevice } = await import("./index.ts");
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64)" });
    const result = await sendToDevice(deniedDevice(), new Uint8Array([1]));
    expect(result.message).toMatch(/usblp/);
    vi.unstubAllGlobals();
  });

  it("finds out at connect time whether the printer can be opened", async () => {
    const { probeDevice } = await import("./index.ts");
    const { isAccessDenied } = await import("./windows.ts");
    expect(isAccessDenied(await probeDevice(deniedDevice()))).toBe(true);
    const fine = Object.assign(deniedDevice(), {
      open: async () => {},
      claimInterface: async () => {},
      selectConfiguration: async () => {},
    });
    expect(await probeDevice(fine)).toBeNull();
  });
});
