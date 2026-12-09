/**
 * Code 39: digits, upper-case letters and seven symbols, self-checking, no
 * check character. Still what a lot of older warehouse, automotive (AIAG) and
 * government (LOGMARS) systems expect.
 *
 * Each character is nine elements -- five bars and four spaces, three of them
 * wide -- with a narrow space between characters and `*` at both ends. Wide
 * is three modules: the top of the 2:1-3:1 range the standard allows, because
 * a wide-to-narrow ratio that survives thermal dot gain reads best.
 */

import { t } from "../../i18n/index.ts";

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%*";

/**
 * Nine bits per character, bar first; a set bit is a wide element. In the
 * order of ALPHABET (as published with the standard, and in ZXing).
 */
const PATTERNS = [
  0x034, 0x121, 0x061, 0x160, 0x031, 0x130, 0x070, 0x025, 0x124, 0x064, 0x109, 0x049, 0x148, 0x019,
  0x118, 0x058, 0x00d, 0x10c, 0x04c, 0x01c, 0x103, 0x043, 0x142, 0x013, 0x112, 0x052, 0x007, 0x106,
  0x046, 0x016, 0x181, 0x0c1, 0x1c0, 0x091, 0x190, 0x0d0, 0x085, 0x184, 0x0c4, 0x0a8, 0x0a2, 0x08a,
  0x02a, 0x094,
];

const WIDE = 3;

/** Why `value` is not Code 39, or null if it is. */
export function checkCode39(value: string): string | null {
  for (const ch of value) {
    if (ch === "*" || !ALPHABET.includes(ch)) {
      return /[a-z]/.test(ch)
        ? t("inspector.barcode.error.code39Lower")
        : t("inspector.barcode.error.code39Char", { char: ch });
    }
  }
  return null;
}

/** Encode to modules, `true` meaning a bar. Throws on a value checkCode39 refuses. */
export function encodeCode39(value: string): boolean[] {
  const error = checkCode39(value);
  if (error) throw new Error(error);

  const modules: boolean[] = [];
  const chars = `*${value}*`;
  for (let c = 0; c < chars.length; c++) {
    if (c > 0) modules.push(false); // narrow inter-character gap
    const pattern = PATTERNS[ALPHABET.indexOf(chars[c]!)]!;
    for (let e = 0; e < 9; e++) {
      const wide = (pattern >> (8 - e)) & 1;
      const bar = e % 2 === 0;
      for (let n = 0; n < (wide ? WIDE : 1); n++) modules.push(bar);
    }
  }
  return modules;
}
