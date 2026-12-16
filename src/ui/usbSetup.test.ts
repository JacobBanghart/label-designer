import { describe, expect, it } from "vite-plus/test";

import { detectOs, LINUX_QUICK_TEST, linuxPermanentSetup, parseUsbId } from "./usbSetup.ts";

describe("USB setup", () => {
  it("opens on the steps for this computer", () => {
    expect(detectOs("Mozilla/5.0 (X11; Linux x86_64) Chrome/131")).toBe("linux");
    expect(detectOs("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131")).toBe("windows");
    expect(detectOs("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131")).toBe("mac");
    expect(detectOs("Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/131")).toBe("chromeos");
    expect(detectOs("")).toBe("linux");
  });

  it("reads a printer id however it is pasted", () => {
    expect(parseUsbId("09c5:0588")).toEqual({ vendor: "09c5", product: "0588" });
    expect(parseUsbId("Bus 003 Device 004: ID 09C5:0588 Memory Corp. Printer")).toEqual({
      vendor: "09c5",
      product: "0588",
    });
    expect(parseUsbId("printer")).toBeNull();
    expect(parseUsbId("09c5")).toBeNull();
  });

  it("writes the shipped udev rule for the printer given, one line per rule", () => {
    const setup = linuxPermanentSetup({ vendor: "1234", product: "abcd" });
    const rules = setup.split("\n").filter((line) => /^(ACTION|SUBSYSTEM)==/.test(line));
    expect(rules).toEqual([
      `ACTION=="add|bind", SUBSYSTEM=="usb", DEVTYPE=="usb_interface", DRIVERS=="usblp", ATTRS{idVendor}=="1234", ATTRS{idProduct}=="abcd", RUN+="/bin/sh -c 'echo -n %k > /sys/bus/usb/drivers/usblp/unbind'"`,
      `SUBSYSTEM=="usb", DEVTYPE=="usb_device", ATTRS{idVendor}=="1234", ATTRS{idProduct}=="abcd", TAG+="uaccess"`,
    ]);
    expect(setup).toContain("/etc/udev/rules.d/99-label-designer.rules");
    expect(setup).toContain("udevadm control --reload-rules");
  });

  it("has a quick test that needs no ids and undoes itself on replug", () => {
    expect(LINUX_QUICK_TEST).not.toMatch(/[0-9a-f]{4}:[0-9a-f]{4}/);
    expect(LINUX_QUICK_TEST).toContain("/sys/bus/usb/drivers/usblp/unbind");
    expect(LINUX_QUICK_TEST).toContain("setfacl");
  });

  it("pastes into any shell: sh runs it, and no $NAME: for zsh to read as a modifier", () => {
    expect(LINUX_QUICK_TEST.split("\n")[0]).toBe("sh <<'EOF'");
    expect(LINUX_QUICK_TEST.split("\n").at(-1)).toBe("EOF");
    expect(LINUX_QUICK_TEST).not.toMatch(/\$[A-Za-z_]\w*:/);
  });
});
