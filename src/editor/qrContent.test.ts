import { describe, expect, it } from "vite-plus/test";

import {
  EMPTY_WIFI,
  encodeWifi,
  isWifiValue,
  parseWifi,
  wifiCaption,
  wifiProblem,
  type WifiContent,
} from "./qrContent.ts";

const home: WifiContent = {
  ssid: "Home",
  security: "WPA",
  password: "correct horse",
  hidden: false,
};

describe("encodeWifi", () => {
  it("writes the format phone cameras read", () => {
    expect(encodeWifi(home)).toBe("WIFI:T:WPA;S:Home;P:correct horse;;");
  });

  it("leaves the password out of an open network and marks a hidden one", () => {
    expect(encodeWifi({ ...home, security: "nopass", hidden: true })).toBe(
      "WIFI:T:nopass;S:Home;H:true;;",
    );
  });

  it("escapes the reserved characters", () => {
    expect(encodeWifi({ ...home, ssid: 'a;b,c:d"e\\f', password: "p;w" })).toBe(
      String.raw`WIFI:T:WPA;S:a\;b\,c\:d\"e\\f;P:p\;w;;`,
    );
  });
});

describe("parseWifi", () => {
  it("round-trips anything encodeWifi writes", () => {
    const cases: WifiContent[] = [
      home,
      { ssid: 'we;ird:"name"\\', security: "WPA", password: "a,b;c:d\\e", hidden: true },
      { ssid: "Cafe", security: "nopass", password: "", hidden: false },
      { ssid: "Old", security: "WEP", password: "12345", hidden: false },
      { ...EMPTY_WIFI },
    ];
    for (const wifi of cases) expect(parseWifi(encodeWifi(wifi))).toEqual(wifi);
  });

  it("reads fields in any order and other generators' spellings", () => {
    expect(parseWifi("WIFI:S:Home;P:correct horse;T:WPA2;;")).toEqual(home);
    expect(parseWifi("wifi:T:SAE;S:Home;P:correct horse;;")).toEqual(home);
    expect(parseWifi("WIFI:S:Home;P:correct horse;;")).toEqual(home);
    expect(parseWifi("WIFI:S:Cafe;;")?.security).toBe("nopass");
  });

  it("is null for anything that is not a Wi-Fi code", () => {
    expect(parseWifi("https://example.com")).toBeNull();
    expect(parseWifi("")).toBeNull();
    expect(isWifiValue("  WIFI:S:x;;")).toBe(true);
  });
});

describe("wifiProblem", () => {
  it("passes a usable network", () => {
    expect(wifiProblem(home)).toBeNull();
    expect(wifiProblem({ ...home, security: "nopass", password: "" })).toBeNull();
    expect(wifiProblem({ ...home, password: "a".repeat(64).replace(/a/g, "f") })).toBeNull();
  });

  it("asks for what is missing or cannot work", () => {
    expect(wifiProblem({ ...home, ssid: "" })).toMatch(/network name/);
    expect(wifiProblem({ ...home, password: "" })).toMatch(/password/);
    expect(wifiProblem({ ...home, password: "short" })).toMatch(/8 to 63/);
    expect(wifiProblem({ ...home, ssid: "x".repeat(33) })).toMatch(/32 bytes/);
    expect(wifiProblem({ ...home, security: "WEP", password: "1234" })).toMatch(/WEP/);
    expect(wifiProblem({ ...home, security: "WEP", password: "0123456789" })).toBeNull();
  });
});

describe("wifiCaption", () => {
  it("names the network and, unless open, the password", () => {
    expect(wifiCaption(home)).toBe("Wi-Fi: Home\nPassword: correct horse");
    expect(wifiCaption({ ...home, security: "nopass" })).toBe("Wi-Fi: Home");
  });
});
