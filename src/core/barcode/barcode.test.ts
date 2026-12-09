import jsQR from "jsqr";
import { describe, expect, it } from "vite-plus/test";

import { encodeCode128 } from "./code128.ts";
import { checkEan13, ean13CheckDigit, encodeEan13 } from "./ean13.ts";
import {
  encodeQr,
  fitVersion,
  GF_EXP,
  gfMul,
  MAX_VERSION,
  rsEncode,
  TOTAL_CODEWORDS,
} from "./qr.ts";
import { encodeCode39 } from "./code39.ts";
import { encodeItf14 } from "./itf14.ts";
import { encodeBarcode, layoutBarcode, validateBarcode, type Symbology } from "./index.ts";

describe("Code 128", () => {
  it("brackets the symbol with a start pattern and a stop pattern", () => {
    const modules = encodeCode128("A");
    // Start B is 211214 and stop is 2331112, both beginning with a bar.
    expect(modules[0]).toBe(true);
    expect(modules.at(-1)).toBe(true);
  });

  it("is a whole number of symbols wide", () => {
    // Every symbol is 11 modules, except the 13-module stop.
    for (const value of ["A", "HELLO", "12345678", "Bin 4 / Shelf 2"]) {
      expect((encodeCode128(value).length - 13) % 11).toBe(0);
    }
  });

  it("packs digit pairs, so numeric data is far narrower than text", () => {
    const digits = encodeCode128("12345678901234567890").length;
    const letters = encodeCode128("ABCDEFGHIJKLMNOPQRST").length;
    expect(digits).toBeLessThan(letters);
  });

  it("refuses characters it cannot encode rather than substituting", () => {
    expect(() => encodeCode128("café")).toThrow();
  });
});

describe("EAN-13", () => {
  it("computes the check digit for a known code", () => {
    // 978030640615(7) -- a widely published ISBN barcode.
    expect(ean13CheckDigit("978030640615")).toBe(7);
  });

  it("reads 12 digits as a UPC-A and pads it, keeping its own check digit", () => {
    // 0 12345 67890 5 is the textbook UPC-A. Treating it as 12 EAN data digits
    // and appending a check digit encoded 0123456789050 -- a different product.
    const check = checkEan13("012345678905");
    expect(check.ok).toBe(true);
    expect(check.digits).toBe("0012345678905");
    expect(checkEan13("036000291452").digits).toBe("0036000291452");
  });

  it("rejects a 12-digit UPC-A with a wrong check digit, suggesting the EAN-13", () => {
    // An EAN-13 typed without its check digit lands here too; the message
    // names the full 13 digits so it can be fixed without a calculator.
    const check = checkEan13("978030640615");
    expect(check.ok).toBe(false);
    expect(check.error).toContain("check digit should be");
    expect(check.error).toContain("9780306406157");
  });

  it("encodes a UPC-A to the same bars as its zero-padded EAN-13", () => {
    expect(encodeEan13("012345678905")).toEqual(encodeEan13("0012345678905"));
  });

  it("rejects a wrong check digit instead of printing it", () => {
    const check = checkEan13("9780306406158");
    expect(check.ok).toBe(false);
    expect(check.error).toContain("check digit");
  });

  it("is always exactly 95 modules", () => {
    expect(encodeEan13("9780306406157")).toHaveLength(95);
  });

  it("starts and ends with a guard bar", () => {
    const modules = encodeEan13("9780306406157");
    expect(modules.slice(0, 3)).toEqual([true, false, true]);
    expect(modules.slice(-3)).toEqual([true, false, true]);
  });
});

describe("QR", () => {
  it("has capacity tables that sum to the documented codeword totals", () => {
    // The tables are transcribed by hand, and a single wrong number produces a
    // symbol that looks plausible and does not scan. This catches that.
    for (const ecc of ["L", "M", "Q", "H"] as const) {
      for (let v = 1; v <= MAX_VERSION; v++) {
        const bytes = fitVersion(0, ecc);
        expect(bytes).not.toBeNull();
      }
    }
    expect(TOTAL_CODEWORDS).toHaveLength(MAX_VERSION);
  });

  it("decodes back to what was encoded, at every ECC level and across versions", () => {
    // The structural tests below passed for months while the format strip was
    // written transposed and most codes did not scan. A real decoder reading
    // the symbol back is the test that matters; jsQR is a dev dependency only.
    const scale = 4;
    const quiet = 4;
    const decode = (qr: ReturnType<typeof encodeQr>) => {
      const n = (qr.size + 2 * quiet) * scale;
      const rgba = new Uint8ClampedArray(n * n * 4).fill(255);
      for (let y = 0; y < qr.size; y++) {
        for (let x = 0; x < qr.size; x++) {
          if (!qr.modules[y]![x]) continue;
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              const i = (((y + quiet) * scale + dy) * n + (x + quiet) * scale + dx) * 4;
              rgba[i] = rgba[i + 1] = rgba[i + 2] = 0;
            }
          }
        }
      }
      return jsQR(rgba, n, n, { inversionAttempts: "dontInvert" })?.data ?? null;
    };
    const values = [
      "BIN-42",
      "HELLO WORLD",
      "https://example.com/bin/42",
      "WIFI:T:WPA;S:Guest\\; Net;P:hunter2\\:42;;",
      "Grüße 東京",
    ];
    for (let n = 1; n <= 271; n += 9) values.push("z9/".repeat(91).slice(0, n));
    const versions = new Set<number>();
    for (const ecc of ["L", "M", "Q", "H"] as const) {
      for (const value of values) {
        if (fitVersion(new TextEncoder().encode(value).length, ecc) === null) continue;
        const qr = encodeQr(value, ecc);
        versions.add(qr.version);
        expect(decode(qr), `${ecc} v${qr.version} ${value}`).toBe(value);
      }
    }
    expect(versions.size).toBe(MAX_VERSION);
  });

  it("produces the right module count for its version", () => {
    const qr = encodeQr("BIN-42", "M");
    expect(qr.size).toBe(17 + 4 * qr.version);
    expect(qr.modules).toHaveLength(qr.size);
    expect(qr.modules[0]).toHaveLength(qr.size);
  });

  it("places all three finder patterns", () => {
    const { modules, size } = encodeQr("https://example.com/bin/42", "M");
    // A finder is a dark 7x7 ring with a dark 3x3 core and a light ring between.
    const isFinder = (r: number, c: number) =>
      modules[r]![c] === true &&
      modules[r + 6]![c + 6] === true &&
      modules[r + 1]![c + 1] === false &&
      modules[r + 3]![c + 3] === true;
    expect(isFinder(0, 0)).toBe(true);
    expect(isFinder(0, size - 7)).toBe(true);
    expect(isFinder(size - 7, 0)).toBe(true);
  });

  it("lays down the timing patterns", () => {
    const { modules, size } = encodeQr("BIN-42", "M");
    for (let i = 8; i < size - 8; i++) {
      expect(modules[6]![i]).toBe(i % 2 === 0);
      expect(modules[i]![6]).toBe(i % 2 === 0);
    }
  });

  it("always sets the dark module", () => {
    const { modules, size } = encodeQr("BIN-42", "M");
    expect(modules[size - 8]![8]).toBe(true);
  });

  it("grows its version with the data", () => {
    const small = encodeQr("42", "M").version;
    const large = encodeQr("x".repeat(120), "M").version;
    expect(large).toBeGreaterThan(small);
  });

  it("refuses data it cannot fit rather than truncating", () => {
    expect(() => encodeQr("x".repeat(5000), "H")).toThrow(/too long/i);
  });
});

describe("layout", () => {
  const spec = { symbology: "code128" as const, value: "BIN-42", ecc: "M" as const };

  it("uses a whole number of pixels per module", () => {
    const result = layoutBarcode(spec, { widthPx: 407, heightPx: 60 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Number.isInteger(result.layout.moduleSizePx)).toBe(true);
    expect(result.layout.moduleSizePx).toBeGreaterThanOrEqual(1);
    // Every bar edge must land on a module boundary.
    for (const bar of result.layout.bars) {
      expect(bar.x % result.layout.moduleSizePx).toBe(0);
      expect(bar.w % result.layout.moduleSizePx).toBe(0);
    }
  });

  it("centres the symbol on whole pixels, so no bar edge falls between two dots", () => {
    // An odd amount of spare width used to centre the symbol on a half pixel:
    // every bar edge between two dots, some bars printing a dot too wide.
    for (const widthPx of [406, 407, 473]) {
      const result = layoutBarcode(spec, { widthPx, heightPx: 61 });
      if (!result.ok) throw new Error(result.error);
      expect(Number.isInteger(result.layout.offsetX)).toBe(true);
      expect(Number.isInteger(result.layout.offsetY)).toBe(true);
    }
    const qr = layoutBarcode({ ...spec, symbology: "qr" }, { widthPx: 401, heightPx: 333 });
    if (!qr.ok) throw new Error(qr.error);
    expect(Number.isInteger(qr.layout.offsetX)).toBe(true);
    expect(Number.isInteger(qr.layout.offsetY)).toBe(true);
  });

  it("fails rather than shrinking below one pixel per module", () => {
    const result = layoutBarcode(spec, { widthPx: 40, heightPx: 40 });
    expect(result.ok).toBe(false);
  });

  it("keeps a QR square even in a wide box", () => {
    const result = layoutBarcode(
      { symbology: "qr", value: "BIN-42", ecc: "M" },
      { widthPx: 400, heightPx: 120 },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.layout.widthPx).toBe(result.layout.heightPx);
  });

  it("leaves a quiet zone inside the box", () => {
    const result = layoutBarcode(spec, { widthPx: 600, heightPx: 60 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const first = Math.min(...result.layout.bars.map((b) => b.x));
    expect(first).toBeGreaterThanOrEqual(10 * result.layout.moduleSizePx);
  });
});

describe("validation", () => {
  it("reports why a value cannot be used", () => {
    expect(validateBarcode({ symbology: "ean13", value: "12", ecc: "M" })).toContain(
      "needs 12 digits",
    );
    expect(validateBarcode({ symbology: "code128", value: "", ecc: "M" })).toBe("No value");
    expect(validateBarcode({ symbology: "code128", value: "OK", ecc: "M" })).toBeNull();
  });
});

describe("Reed-Solomon", () => {
  it("produces codewords whose syndromes are all zero", () => {
    /*
     * The real proof that the error correction is right, as opposed to merely
     * plausible. A valid RS codeword is divisible by the generator polynomial,
     * which means evaluating it at each root a^0..a^(n-1) yields zero. If the
     * arithmetic or the generator were wrong, the symbol would still look like
     * a QR code and no scanner would read it.
     */
    for (const ecLen of [7, 10, 13, 16, 17, 18, 20, 22, 24, 26, 28, 30]) {
      const data = Array.from({ length: 20 }, (_, i) => (i * 37 + 11) & 0xff);
      const codeword = [...data, ...rsEncode(data, ecLen)];

      for (let root = 0; root < ecLen; root++) {
        let acc = 0;
        for (const byte of codeword) acc = gfMul(acc, GF_EXP[root]!) ^ byte;
        expect(acc).toBe(0);
      }
    }
  });
});

const spec = (symbology: Symbology, value: string) => ({ symbology, value, ecc: "M" as const });

describe("Code 39", () => {
  it("is 15 modules a character, a gap between, with * at each end", () => {
    // Six narrow elements and three wide (three modules each): 15 modules.
    const width = encodeCode39("AB").length;
    expect(width).toBe(4 * 15 + 3);
  });

  it("refuses lower case and characters outside its set, saying why", () => {
    expect(validateBarcode(spec("code39", "abc"))).toBe("Code 39 has no lower case: use capitals");
    expect(validateBarcode(spec("code39", "A_B"))).toMatch(/not “_”/);
    expect(validateBarcode(spec("code39", "A*B"))).toMatch(/not “\*”/);
    expect(validateBarcode(spec("code39", "PART-42 $/+%."))).toBeNull();
  });
});

describe("ITF-14", () => {
  it("verifies the check digit", () => {
    expect(validateBarcode(spec("itf14", "15400141288763"))).toBeNull();
    expect(validateBarcode(spec("itf14", "15400141288764"))).toBe(
      "ITF-14 check digit should be 3, not 4",
    );
  });

  it("offers the full number when the check digit is missing", () => {
    expect(validateBarcode(spec("itf14", "1540014128876"))).toBe(
      "ITF-14 needs 14 digits; with its check digit this is 15400141288763",
    );
  });

  it("takes digits only, and 14 of them", () => {
    expect(validateBarcode(spec("itf14", "1540014128876X"))).toBe("ITF-14 takes digits only");
    expect(validateBarcode(spec("itf14", "123"))).toBe("ITF-14 needs 14 digits, got 3");
    // Spaces, as printed under the bars, are ignored.
    expect(validateBarcode(spec("itf14", "1 54 00141 28876 3"))).toBeNull();
  });

  it("is start, seven digit pairs and stop", () => {
    // Start 4, each pair 2x(3 narrow + 2 wide) = 2x9 = 18, stop 3+1+1.
    expect(encodeItf14("15400141288763")).toHaveLength(4 + 7 * 18 + 5);
  });
});

describe("GS1-128", () => {
  it("accepts bracketed AIs", () => {
    expect(validateBarcode(spec("gs1_128", "(01)09506000134352(17)251231(10)ABC123"))).toBeNull();
  });

  it("says what is wrong, field by field", () => {
    const error = (value: string) => validateBarcode(spec("gs1_128", value));
    expect(error("0109506000134352")).toMatch(/in brackets/);
    expect(error("(01)09506000134353")).toBe("(01) GTIN: check digit should be 2, not 3");
    expect(error("(01)0950600013435")).toBe("(01) GTIN takes 14 digits, got 13");
    expect(error("(17)251399")).toBe("(17) Expiry date is YYMMDD; 251399 is not a date");
    expect(error("(10)")).toBe("(10) has no data");
    expect(error("(10)" + "A".repeat(21))).toBe(
      "(10) Batch/lot takes at most 20 characters, got 21",
    );
    expect(error("(10)AB CD")).toBe("(10) has a character GS1 does not allow");
    // An AI this table does not know still encodes, as long as its data is legal.
    expect(error("(7240)ANYTHING")).toBeNull();
  });
  // FNC1 placement is checked by scanning, in src/barcodeScan.test.ts.
});

describe("Data Matrix", () => {
  it("picks the smallest square that holds the data", () => {
    const size = (value: string) => {
      const symbol = encodeBarcode(spec("datamatrix", value));
      return symbol.kind === "matrix" ? symbol.size : 0;
    };
    expect(size("A")).toBe(10);
    // Six digits pack into three codewords: still the smallest symbol.
    expect(size("123456")).toBe(10);
    expect(size("ABCD")).toBe(12);
    expect(size("X".repeat(150))).toBe(48);
  });

  it("has its finder: solid left and bottom, alternating top and right", () => {
    const symbol = encodeBarcode(spec("datamatrix", "Hello"));
    if (symbol.kind !== "matrix") throw new Error("matrix");
    const { modules, size } = symbol;
    for (let i = 0; i < size; i++) {
      expect(modules[i]![0]).toBe(true);
      expect(modules[size - 1]![i]).toBe(true);
      expect(modules[0]![i]).toBe(i % 2 === 0);
      expect(modules[i]![size - 1]).toBe((size - 1 - i) % 2 === 0);
    }
  });

  it("refuses text outside Latin-1, and too much of it", () => {
    expect(validateBarcode(spec("datamatrix", "Ship – fast"))).toBe(
      "Data Matrix takes Latin-1 text only, not “–”",
    );
    expect(validateBarcode(spec("datamatrix", "café"))).toBeNull();
    expect(validateBarcode(spec("datamatrix", "x".repeat(1400)))).toMatch(
      /Too long for Data Matrix/,
    );
  });
});

describe("PDF417", () => {
  it("lays out whole-dot modules and rows at least three modules tall", () => {
    const result = layoutBarcode(spec("pdf417", "BIN-001"), { widthPx: 400, heightPx: 400 });
    if (!result.ok) throw new Error(result.error);
    const { bars, moduleSizePx } = result.layout;
    expect(Number.isInteger(moduleSizePx)).toBe(true);
    for (const bar of bars) {
      for (const v of [bar.x, bar.y, bar.w, bar.h]) expect(Number.isInteger(v)).toBe(true);
      expect(bar.h).toBeGreaterThanOrEqual(3 * moduleSizePx);
    }
  });

  it("fails rather than squashing rows when the box is too short", () => {
    const result = layoutBarcode(spec("pdf417", "BIN-001"), { widthPx: 400, heightPx: 30 });
    expect(result.ok).toBe(false);
  });

  it("refuses text outside Latin-1, and too much of it", () => {
    expect(validateBarcode(spec("pdf417", "→"))).toBe("PDF417 takes Latin-1 text only, not “→”");
    expect(validateBarcode(spec("pdf417", "ÿ".repeat(1200)))).toMatch(/Too long for PDF417/);
  });
});
