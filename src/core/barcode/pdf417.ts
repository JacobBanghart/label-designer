/**
 * PDF417: the stacked barcode on driving licences, boarding passes and
 * freight labels. Rows of 17-module codewords between start and stop
 * patterns, each row with indicators that tell a reader where it is.
 *
 * Data is split into runs and each compacted its best way: 13 or more digits
 * in numeric compaction (about 2.9 digits a codeword), printable text in text
 * compaction (two characters a codeword), anything else as bytes (1.2 a
 * codeword). Latin-1 only: PDF417's default character set, and what readers
 * assume without an ECI.
 *
 * The error-correction level follows the standard's recommended minimum for
 * the amount of data. Columns are chosen from the data alone -- for a symbol
 * about three times as wide as tall -- so the encoding never depends on the box
 * it is drawn in, only its module size does.
 */

import { t } from "../../i18n/index.ts";
import { pdf417Pattern } from "./pdf417Table.ts";

const TEXT_LATCH = 900;
const BYTE_LATCH = 901;
const BYTE_LATCH_6 = 924;
const NUMERIC_LATCH = 902;
const PAD = 900;

/** Most codewords a symbol holds, ECC included. */
const MAX_CODEWORDS = 928;
const MAX_COLUMNS = 30;
const MIN_ROWS = 3;
const MAX_ROWS = 90;

/* ------------------------------------------------------ Text compaction ---- */

type Submode = "alpha" | "lower" | "mixed" | "punct";

const MIXED = "0123456789&\r\t,:#-.$/+%*=^";
const PUNCT = ";<>@[\\]_`~!\r\t,:\n-.$/\"|*()?{}'";

const AL = { lower: 27, mixed: 28, punctShift: 29 };

function isAlpha(ch: string): boolean {
  return (ch >= "A" && ch <= "Z") || ch === " ";
}
function isLower(ch: string): boolean {
  return (ch >= "a" && ch <= "z") || ch === " ";
}
function isMixed(ch: string): boolean {
  return MIXED.includes(ch) || ch === " ";
}
function isPunct(ch: string): boolean {
  return PUNCT.includes(ch);
}
function isText(ch: string): boolean {
  return isAlpha(ch) || isLower(ch) || isMixed(ch) || isPunct(ch);
}

/** Text compaction values (0-29) for `text`, starting in Alpha. */
function textValues(text: string): number[] {
  const out: number[] = [];
  let mode: Submode = "alpha";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    switch (mode) {
      case "alpha":
        if (isAlpha(ch)) out.push(ch === " " ? 26 : ch.charCodeAt(0) - 65);
        else if (isLower(ch)) {
          out.push(AL.lower);
          mode = "lower";
          i--;
        } else if (isMixed(ch)) {
          out.push(AL.mixed);
          mode = "mixed";
          i--;
        } else out.push(AL.punctShift, PUNCT.indexOf(ch));
        break;
      case "lower":
        if (isLower(ch)) out.push(ch === " " ? 26 : ch.charCodeAt(0) - 97);
        else if (isAlpha(ch))
          out.push(27, ch.charCodeAt(0) - 65); // shift to alpha
        else if (isMixed(ch)) {
          out.push(28);
          mode = "mixed";
          i--;
        } else out.push(29, PUNCT.indexOf(ch));
        break;
      case "mixed":
        if (isMixed(ch)) out.push(ch === " " ? 26 : MIXED.indexOf(ch));
        else if (isAlpha(ch)) {
          out.push(28);
          mode = "alpha";
          i--;
        } else if (isLower(ch)) {
          out.push(27);
          mode = "lower";
          i--;
        } else if (i + 1 < text.length && isPunct(text[i + 1]!) && !isMixed(text[i + 1]!)) {
          out.push(25); // latch to punctuation for a run of it
          mode = "punct";
          i--;
        } else out.push(29, PUNCT.indexOf(ch));
        break;
      case "punct":
        if (isPunct(ch)) out.push(PUNCT.indexOf(ch));
        else {
          out.push(29); // back to alpha
          mode = "alpha";
          i--;
        }
        break;
    }
  }
  if (out.length % 2 === 1) out.push(29); // pad with a shift that shifts nothing
  const codewords: number[] = [];
  for (let i = 0; i < out.length; i += 2) codewords.push(out[i]! * 30 + out[i + 1]!);
  return codewords;
}

/* ----------------------------------------------- Byte/numeric compaction ---- */

function byteCodewords(bytes: readonly number[]): number[] {
  const out: number[] = [bytes.length % 6 === 0 ? BYTE_LATCH_6 : BYTE_LATCH];
  let i = 0;
  for (; i + 6 <= bytes.length; i += 6) {
    // Six bytes are a 48-bit number, written as five base-900 digits.
    let v = 0n;
    for (let j = 0; j < 6; j++) v = (v << 8n) | BigInt(bytes[i + j]!);
    const group: number[] = [];
    for (let j = 0; j < 5; j++) {
      group.unshift(Number(v % 900n));
      v /= 900n;
    }
    out.push(...group);
  }
  for (; i < bytes.length; i++) out.push(bytes[i]!);
  return out;
}

function numericCodewords(digits: string): number[] {
  const out: number[] = [NUMERIC_LATCH];
  for (let i = 0; i < digits.length; i += 44) {
    // Up to 44 digits behind a leading 1, as a base-900 number.
    let v = BigInt(`1${digits.slice(i, i + 44)}`);
    const group: number[] = [];
    while (v > 0n) {
      group.unshift(Number(v % 900n));
      v /= 900n;
    }
    out.push(...group);
  }
  return out;
}

/** Data codewords for `value`: runs of digits, text, and bytes, each compacted. */
function dataCodewords(value: string): number[] {
  const out: number[] = [];
  let mode: "text" | "byte" | "numeric" = "text";
  let i = 0;
  while (i < value.length) {
    let digits = 0;
    while (i + digits < value.length && /\d/.test(value[i + digits]!)) digits++;
    if (digits >= 13) {
      out.push(...numericCodewords(value.slice(i, i + digits)));
      mode = "numeric";
      i += digits;
      continue;
    }
    // Text up to the next long digit run or non-text character.
    let end = i;
    while (end < value.length && isText(value[end]!)) {
      let run = 0;
      while (end + run < value.length && /\d/.test(value[end + run]!)) run++;
      if (run >= 13) break;
      end += Math.max(1, run);
    }
    if (end > i) {
      if (mode !== "text") out.push(TEXT_LATCH);
      out.push(...textValues(value.slice(i, end)));
      mode = "text";
      i = end;
      continue;
    }
    // Bytes up to the next text character.
    let stop = i;
    while (stop < value.length && !isText(value[stop]!)) stop++;
    const bytes: number[] = [];
    for (let j = i; j < stop; j++) bytes.push(value.charCodeAt(j));
    out.push(...byteCodewords(bytes));
    mode = "byte";
    i = stop;
  }
  return out;
}

/* ------------------------------------------------------ Error correction ---- */

/** Generator coefficients for 2^(level+1) ECC codewords over GF(929), constant first. */
function eccCoefficients(count: number): number[] {
  // (x - 3)(x - 3^2)...(x - 3^count), lowest power first.
  let poly = [1];
  let root = 1;
  for (let i = 0; i < count; i++) {
    root = (root * 3) % 929;
    const next = Array.from({ length: poly.length + 1 }, () => 0);
    for (let j = 0; j < poly.length; j++) {
      next[j] = (next[j]! + 929 - ((poly[j]! * root) % 929)) % 929;
      next[j + 1] = (next[j + 1]! + poly[j]!) % 929;
    }
    poly = next;
  }
  return poly.slice(0, count);
}

function eccCodewords(data: readonly number[], level: number): number[] {
  const k = 2 ** (level + 1);
  const coef = eccCoefficients(k);
  const e = Array.from({ length: k }, () => 0);
  for (const d of data) {
    const t1 = (d + e[k - 1]!) % 929;
    for (let j = k - 1; j >= 1; j--) {
      const t2 = (t1 * coef[j]!) % 929;
      e[j] = (e[j - 1]! + 929 - t2) % 929;
    }
    e[0] = (929 - ((t1 * coef[0]!) % 929)) % 929;
  }
  return e.map((v) => (929 - v) % 929).reverse();
}

/** The standard's recommended minimum error-correction level for `n` data codewords. */
function eccLevel(n: number): number {
  if (n <= 40) return 2;
  if (n <= 160) return 3;
  if (n <= 320) return 4;
  return 5;
}

/* --------------------------------------------------------------- Symbol ---- */

interface Shape {
  rows: number;
  columns: number;
}

/** Columns and rows for `count` codewords: about three times as wide as tall. */
function chooseShape(count: number): Shape | null {
  let best: (Shape & { score: number }) | null = null;
  for (let columns = 1; columns <= MAX_COLUMNS; columns++) {
    const rows = Math.max(MIN_ROWS, Math.ceil(count / columns));
    if (rows > MAX_ROWS || rows * columns > MAX_CODEWORDS) continue;
    const width = 17 * columns + 69;
    const height = rows * 3;
    const score = Math.abs(Math.log(width / height / 3));
    if (!best || score < best.score) best = { rows, columns, score };
  }
  return best;
}

/** Why `value` cannot be a PDF417, or null. */
export function checkPdf417(value: string): string | null {
  for (const ch of value) {
    if (ch.codePointAt(0)! > 255) {
      return t("inspector.barcode.error.latin1", { name: "PDF417", char: ch });
    }
  }
  const n = dataCodewords(value).length + 1;
  const total = n + 2 ** (eccLevel(n) + 1);
  return total > MAX_CODEWORDS || chooseShape(total) === null
    ? t("inspector.barcode.error.codewords", {
        name: "PDF417",
        count: String(total),
        max: String(MAX_CODEWORDS),
      })
    : null;
}

export interface Pdf417Symbol {
  /** Each row's modules, `true` a bar; every row the same width. */
  rows: boolean[][];
  /** Modules across a row. */
  width: number;
}

const START = 0b11111111010101000;
const STOP = 0b111111101000101001;

function pushBits(row: boolean[], pattern: number, length: number) {
  for (let b = length - 1; b >= 0; b--) row.push(((pattern >> b) & 1) === 1);
}

export function encodePdf417(value: string): Pdf417Symbol {
  const error = checkPdf417(value);
  if (error) throw new Error(error);

  const data = dataCodewords(value);
  const level = eccLevel(data.length + 1);
  const ecc = 2 ** (level + 1);
  const shape = chooseShape(data.length + 1 + ecc)!;
  const { rows, columns } = shape;

  // Length descriptor, data, padding to fill the grid, then error correction.
  const padCount = rows * columns - data.length - 1 - ecc;
  const body = [
    data.length + 1 + padCount,
    ...data,
    ...Array.from({ length: padCount }, () => PAD),
  ];
  const codewords = [...body, ...eccCodewords(body, level)];

  const out: boolean[][] = [];
  for (let r = 0; r < rows; r++) {
    const cluster = r % 3;
    const base = Math.floor(r / 3) * 30;
    const rowsPart = Math.floor((rows - 1) / 3);
    const levelPart = level * 3 + ((rows - 1) % 3);
    const left = base + [rowsPart, levelPart, columns - 1][cluster]!;
    const right = base + [columns - 1, rowsPart, levelPart][cluster]!;

    const row: boolean[] = [];
    pushBits(row, START, 17);
    pushBits(row, pdf417Pattern(cluster, left), 17);
    for (let c = 0; c < columns; c++) {
      pushBits(row, pdf417Pattern(cluster, codewords[r * columns + c]!), 17);
    }
    pushBits(row, pdf417Pattern(cluster, right), 17);
    pushBits(row, STOP, 18);
    out.push(row);
  }
  return { rows: out, width: out[0]!.length };
}
