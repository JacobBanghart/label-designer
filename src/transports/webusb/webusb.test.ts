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
