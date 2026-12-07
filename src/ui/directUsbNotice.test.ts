import { describe, expect, it } from "vite-plus/test";

import { directUsbNotice, NO_WEBUSB_NOTICE } from "./directUsbNotice.ts";

describe("directUsbNotice", () => {
  it("says nothing where WebUSB exists", () => {
    expect(directUsbNotice({ usb: {} })).toBeNull();
  });

  it("points at Print where navigator.usb is missing", () => {
    expect(directUsbNotice({})).toBe(NO_WEBUSB_NOTICE);
    expect(directUsbNotice({ usb: undefined })).toBe(NO_WEBUSB_NOTICE);
    expect(directUsbNotice(undefined)).toBe(NO_WEBUSB_NOTICE);
  });
});
