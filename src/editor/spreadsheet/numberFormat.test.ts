import { describe, expect, it } from "vite-plus/test";

import { formatCell, formatGeneral, formatNumber, serialToDate } from "./numberFormat.ts";

describe("formatGeneral", () => {
  it("shows numbers the way General does", () => {
    expect(formatGeneral(0)).toBe("0");
    expect(formatGeneral(42)).toBe("42");
    expect(formatGeneral(-3.5)).toBe("-3.5");
    expect(formatGeneral(0.1 + 0.2)).toBe("0.3");
    expect(formatGeneral(123456789012)).toBe("1.23457E+11");
    expect(formatGeneral(1e-10)).toBe("1E-10");
  });
});

describe("formatNumber", () => {
  const cases: [number, string, string][] = [
    [3.14159, "0.00", "3.14"],
    [1234567.891, "#,##0.00", "1,234,567.89"],
    [1234, "#,##0", "1,234"],
    [0.5, "0%", "50%"],
    [0.1234, "0.0%", "12.3%"],
    [501, "00000", "00501"],
    [2125551234, "(000) 000-0000", "(212) 555-1234"],
    [12.5, '"$"#,##0.00', "$12.50"],
    [-12.5, '"$"#,##0.00_);\\("$"#,##0.00\\)', "($12.50)"],
    [12.5, '"$"#,##0.00_);\\("$"#,##0.00\\)', "$12.50 "],
    [0, '0.00;-0.00;"zero"', "zero"],
    [-4, "0", "-4"],
    [1500000, '#,##0,,"M"', "2M"],
    [0.5, "#.00", ".50"],
    [2.5, "0.###", "2.5"],
    [12345.678, "0.00E+00", "1.23E+04"],
    [12.5, "[$€-407]#,##0.00", "€12.50"],
    [7, "[Red]0", "7"],
    [42, '"Bin "0', "Bin 42"],
    [150, '[>=100]"big";"small"', "big"],
    [5, '[>=100]"big";"small"', "small"],
    [3, "General", "3"],
    [3, '0" pcs"', "3 pcs"],
  ];
  for (const [value, code, shown] of cases) {
    it(`${value} with ${code} -> ${shown}`, () => {
      expect(formatNumber(value, code)).toBe(shown);
    });
  }

  it("formats dates and times", () => {
    // 45672 is 2025-01-15 in the 1900 system.
    expect(formatNumber(45672, "mm/dd/yyyy")).toBe("01/15/2025");
    expect(formatNumber(45672, "m/d/yyyy")).toBe("1/15/2025");
    expect(formatNumber(45672, "d-mmm-yy")).toBe("15-Jan-25");
    expect(formatNumber(45672, "dddd, mmmm d")).toBe("Wednesday, January 15");
    expect(formatNumber(45672, "yyyy-mm-dd")).toBe("2025-01-15");
    expect(formatNumber(45672.5875, "yyyy-mm-dd hh:mm")).toBe("2025-01-15 14:06");
    expect(formatNumber(0.5875, "h:mm AM/PM")).toBe("2:06 PM");
    expect(formatNumber(0.25, "h:mm:ss AM/PM")).toBe("6:00:00 AM");
    expect(formatNumber(1.5, "[h]:mm:ss")).toBe("36:00:00");
    expect(formatNumber(0.000_011_574, "mm:ss.0")).toBe("00:01.0");
    expect(formatNumber(45672, "[$-409]mmmm d, yyyy")).toBe("January 15, 2025");
  });

  it("follows the 1900 leap-year bug and the 1904 system", () => {
    expect(serialToDate(1, false).toISOString().slice(0, 10)).toBe("1900-01-01");
    expect(serialToDate(59, false).toISOString().slice(0, 10)).toBe("1900-02-28");
    expect(serialToDate(61, false).toISOString().slice(0, 10)).toBe("1900-03-01");
    expect(formatNumber(0, "yyyy-mm-dd", { date1904: true })).toBe("1904-01-01");
  });
});

describe("formatCell", () => {
  it("uses built-in formats by id", () => {
    expect(formatCell(45672, 14, undefined)).toBe("1/15/2025");
    expect(formatCell(0.5, 9, undefined)).toBe("50%");
    expect(formatCell(1234.5, 4, undefined)).toBe("1,234.50");
    expect(formatCell(12, 49, undefined)).toBe("12");
  });

  it("shows the short date in the user's locale", () => {
    expect(formatCell(45672, 14, undefined, { locale: "en-GB" })).toBe("15/01/2025");
    expect(formatCell(45672, 14, undefined, { locale: "en-US" })).toBe("1/15/2025");
  });

  it("prefers a custom code", () => {
    expect(formatCell(5, 164, "000")).toBe("005");
  });
});
