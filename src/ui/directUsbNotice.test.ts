import { describe, expect, it } from "vite-plus/test";

import { directUsbNotice, noWebUsbNotice, phoneUsbNotice } from "./directUsbNotice.ts";

describe("directUsbNotice", () => {
  it("says nothing where WebUSB exists", () => {
    expect(directUsbNotice({ usb: {} })).toBeNull();
    expect(directUsbNotice({ usb: {} }, false)).toBeNull();
  });

  it("points at Print where navigator.usb is missing", () => {
    expect(directUsbNotice({})).toBe(noWebUsbNotice());
    expect(directUsbNotice({ usb: undefined })).toBe(noWebUsbNotice());
    expect(directUsbNotice(undefined)).toBe(noWebUsbNotice());
  });

  // Android Chrome has navigator.usb; its desktop setup steps still do not apply.
  it("gives a phone the one-line notice even where WebUSB exists", () => {
    expect(directUsbNotice({ usb: {} }, true)).toBe(phoneUsbNotice());
    expect(directUsbNotice({}, true)).toBe(phoneUsbNotice());
    expect(phoneUsbNotice()).toMatch(/needs a computer/);
    expect(phoneUsbNotice()).toMatch(/PDF/);
  });
});
