/**
 * ITF-14: a 14-digit GTIN as Interleaved 2 of 5, the barcode printed on
 * shipping cartons. Digits are taken in pairs, the first drawn in the bars and
 * the second in the spaces between them.
 *
 * Wide elements are three modules (the 2.25:1-3:1 range's top) for the same
 * reason as Code 39. The bearer bars ITF-14 calls for on corrugated board are
 * left out: they stop a misprinted edge reading as a short scan on rough
 * stock, and a thermal label's edge is clean.
 */

import { t } from "../../i18n/index.ts";
import { checkDigitError, gs1CheckDigit } from "./gs1.ts";

/** Five elements per digit; a set bit is wide. */
const DIGITS = [0x06, 0x11, 0x09, 0x18, 0x05, 0x14, 0x0c, 0x03, 0x12, 0x0a];
const WIDE = 3;

export interface Itf14Check {
  ok: boolean;
  digits?: string;
  error?: string;
}

/** Validate an ITF-14 value: 14 digits (spaces ignored), check digit verified. */
export function checkItf14(value: string): Itf14Check {
  const digits = value.replace(/\s/g, "");
  if (!/^\d+$/.test(digits)) {
    return { ok: false, error: t("inspector.barcode.error.digitsOnly", { name: "ITF-14" }) };
  }
  if (digits.length === 13) {
    return {
      ok: false,
      error: t("inspector.barcode.error.itf14AddCheck", {
        full: `${digits}${gs1CheckDigit(digits)}`,
      }),
    };
  }
  if (digits.length !== 14) {
    return {
      ok: false,
      error: t("inspector.barcode.error.itf14Length", { got: String(digits.length) }),
    };
  }
  const error = checkDigitError(digits);
  return error
    ? { ok: false, error: t("inspector.barcode.error.itf14Prefixed", { error }) }
    : { ok: true, digits };
}

function push(modules: boolean[], bar: boolean, wide: boolean) {
  for (let n = 0; n < (wide ? WIDE : 1); n++) modules.push(bar);
}

/** Encode to modules, `true` meaning a bar. */
export function encodeItf14(value: string): boolean[] {
  const check = checkItf14(value);
  if (!check.ok || !check.digits) throw new Error(check.error ?? "invalid ITF-14");
  const d = check.digits;

  const modules: boolean[] = [];
  // Start: narrow bar, space, bar, space.
  for (let i = 0; i < 4; i++) push(modules, i % 2 === 0, false);
  for (let i = 0; i < d.length; i += 2) {
    const bars = DIGITS[Number(d[i])]!;
    const spaces = DIGITS[Number(d[i + 1])]!;
    for (let e = 4; e >= 0; e--) {
      push(modules, true, ((bars >> e) & 1) === 1);
      push(modules, false, ((spaces >> e) & 1) === 1);
    }
  }
  // Stop: wide bar, narrow space, narrow bar.
  push(modules, true, true);
  push(modules, false, false);
  push(modules, true, false);
  return modules;
}
