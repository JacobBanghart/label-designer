import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { DEFAULT_ESCPOS_SETTINGS } from "../../core/escpos.ts";
import { resolveGeometry } from "../../core/label.ts";
import { createMonoRaster } from "../../core/raster.ts";
import { DEFAULT_TSPL_SETTINGS } from "../../core/tspl.ts";
import { DEFAULT_ZPL_SETTINGS } from "../../core/zpl.ts";
import { encodeForDevice } from "./index.ts";
import {
  effectiveLanguage,
  isReceiptWidth,
  loadProfile,
  profileKey,
  saveProfile,
  suggestLanguage,
} from "./profile.ts";

/** A Map-backed localStorage. */
function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    map,
  };
}

const zebra = { vendorId: 0x0a5f, productId: 0x0164, serialNumber: "Z1" };
const epson = { vendorId: 0x04b8, productId: 0x0202, serialNumber: "E1" };
const rollo = { vendorId: 0x09c5, productId: 0x0588, serialNumber: "R1" };
const text = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

describe("suggestLanguage", () => {
  it("suggests ZPL for Zebra and ESC/POS for receipt-printer makers", () => {
    expect(suggestLanguage(zebra, false)).toBe("zpl");
    expect(suggestLanguage(epson, false)).toBe("escpos");
  });

  it("goes by the stock for an unknown maker, TSPL for labels", () => {
    expect(suggestLanguage(rollo, false)).toBe("tspl");
    expect(suggestLanguage(rollo, true)).toBe("escpos");
    expect(suggestLanguage(null, false)).toBe("tspl");
  });

  it("puts the maker ahead of the stock", () => {
    expect(suggestLanguage(zebra, true)).toBe("zpl");
  });
});

describe("isReceiptWidth", () => {
  it("recognises both receipt rolls as the rasterizer sizes them, at both DPIs", () => {
    for (const dpi of [203, 300]) {
      for (const mm of [80, 58]) {
        const g = resolveGeometry(
          { shape: "rect", widthIn: mm / 25.4, heightIn: 4 },
          "portrait",
          dpi,
        );
        expect(isReceiptWidth(g.widthPx, dpi)).toBe(true);
      }
    }
  });

  it("does not take label stock for receipt paper", () => {
    for (const widthIn of [2, 3, 4, 2.25]) expect(isReceiptWidth(widthIn * 203, 203)).toBe(false);
  });
});

describe("printer profiles", () => {
  let storage: ReturnType<typeof fakeStorage>;
  beforeEach(() => {
    storage = fakeStorage();
    vi.stubGlobal("localStorage", storage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("remembers the language per printer", () => {
    saveProfile(zebra, { ...loadProfile(zebra), language: "tspl" });
    expect(loadProfile(zebra).language).toBe("tspl");
    expect(loadProfile(epson).language).toBeUndefined();
    expect(profileKey(zebra)).not.toBe(profileKey({ ...zebra, serialNumber: "Z2" }));
  });

  it("uses the suggestion until a language is picked", () => {
    const profile = loadProfile(zebra);
    expect(effectiveLanguage(profile, zebra, false)).toBe("zpl");
    expect(effectiveLanguage({ ...profile, language: "escpos" }, zebra, false)).toBe("escpos");
  });

  it("starts a new printer from the TSPL calibration saved before profiles existed", () => {
    storage.setItem("label-designer:tspl", JSON.stringify({ density: 12, offsetXDots: -13 }));
    const profile = loadProfile(rollo);
    expect(profile.tspl).toEqual({ ...DEFAULT_TSPL_SETTINGS, density: 12, offsetXDots: -13 });
    expect(profile.zpl).toEqual(DEFAULT_ZPL_SETTINGS);
    expect(profile.escpos).toEqual(DEFAULT_ESCPOS_SETTINGS);
  });

  it("ignores a stored language it does not know", () => {
    storage.setItem(profileKey(rollo), JSON.stringify({ language: "epl" }));
    expect(loadProfile(rollo).language).toBeUndefined();
  });

  it("survives storage that throws", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    });
    expect(loadProfile(zebra).tspl).toEqual(DEFAULT_TSPL_SETTINGS);
    expect(() => saveProfile(zebra, loadProfile(zebra))).not.toThrow();
  });
});

describe("encodeForDevice", () => {
  beforeEach(() => vi.stubGlobal("localStorage", fakeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  const label = () => createMonoRaster(406, 203, 203);
  const receipt = () => createMonoRaster(639, 400, 203);
  const asDevice = (d: object) => d as USBDevice;

  it("speaks each printer's suggested language", () => {
    expect(text(encodeForDevice(asDevice(rollo), [label()], 1))).toMatch(/^SIZE /);
    expect(text(encodeForDevice(asDevice(zebra), [label()], 1))).toMatch(/^~SD15\n\^XA/);
    expect(encodeForDevice(asDevice(epson), [label()], 1).slice(0, 2)).toEqual(
      Uint8Array.from([0x1b, 0x40]),
    );
    // An unknown maker printing receipt paper gets ESC/POS.
    expect(encodeForDevice(asDevice(rollo), [receipt()], 1).slice(0, 2)).toEqual(
      Uint8Array.from([0x1b, 0x40]),
    );
  });

  it("follows the language the user picked over the suggestion", () => {
    saveProfile(zebra, { ...loadProfile(zebra), language: "tspl" });
    expect(text(encodeForDevice(asDevice(zebra), [label()], 2))).toMatch(/PRINT 1,2\n$/);
  });

  it("concatenates a batch, one complete job per label", () => {
    const zpl = text(encodeForDevice(asDevice(zebra), [label(), label(), label()], 1));
    expect(zpl.match(/\^XA/g)).toHaveLength(3);
    expect(zpl.match(/\^XZ/g)).toHaveLength(3);
  });
});
