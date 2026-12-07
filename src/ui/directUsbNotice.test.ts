import { describe, expect, it } from "vite-plus/test";

import { directUsbNotice, NO_WEBUSB_NOTICE, PHONE_USB_NOTICE } from "./directUsbNotice.ts";

describe("directUsbNotice", () => {
  it("says nothing where WebUSB exists", () => {
    expect(directUsbNotice({ usb: {} })).toBeNull();
    expect(directUsbNotice({ usb: {} }, false)).toBeNull();
  });

  it("points at Print where navigator.usb is missing", () => {
    expect(directUsbNotice({})).toBe(NO_WEBUSB_NOTICE);
    expect(directUsbNotice({ usb: undefined })).toBe(NO_WEBUSB_NOTICE);
    expect(directUsbNotice(undefined)).toBe(NO_WEBUSB_NOTICE);
  });

  // Android Chrome has navigator.usb; its desktop setup steps still do not apply.
  it("gives a phone the one-line notice even where WebUSB exists", () => {
    expect(directUsbNotice({ usb: {} }, true)).toBe(PHONE_USB_NOTICE);
    expect(directUsbNotice({}, true)).toBe(PHONE_USB_NOTICE);
    expect(PHONE_USB_NOTICE).toMatch(/needs a computer/);
    expect(PHONE_USB_NOTICE).toMatch(/PDF/);
  });
});
