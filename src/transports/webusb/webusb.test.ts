import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { watchGrantedDevice } from "./index.ts";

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
    const stop = watchGrantedDevice((connected) => seen.push(connected));
    await flush();
    expect(seen).toEqual([true]);
    stop();
  });

  it("follows the printer being unplugged and plugged back in", async () => {
    const usb = new FakeUsb();
    usb.devices = [{}];
    vi.stubGlobal("navigator", { usb });

    const seen: boolean[] = [];
    const stop = watchGrantedDevice((connected) => seen.push(connected));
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
    watchGrantedDevice((connected) => seen.push(connected))();
    await flush();
    expect(seen).toEqual([]);
  });
});
