/**
 * Data Matrix ECC 200, square symbols 10x10 to 132x132.
 *
 * Encoded in ASCII mode -- two digits to a codeword, one codeword per ASCII
 * character, two for Latin-1 above 127 -- which every reader handles. The
 * denser C40/Text/EDIFACT modes are left out: they save a few modules on long
 * upper-case runs, at the cost of a mode-switching optimiser that is easy to
 * get subtly wrong, and a symbol a size larger still prints at whole dots.
 *
 * Error correction is Reed-Solomon over GF(256) with the field polynomial
 * x^8+x^5+x^3+x^2+1 (301) -- not QR's -- and generator roots a^1..a^n.
 * Codewords go into the grid with the standard's diagonal "utah" placement.
 */

import { t } from "../../i18n/index.ts";

/** Square sizes: modules per side, data regions per side, data codewords, ECC per block, blocks. */
const SIZES: readonly (readonly [number, number, number, number, number])[] = [
  [10, 1, 3, 5, 1],
  [12, 1, 5, 7, 1],
  [14, 1, 8, 10, 1],
  [16, 1, 12, 12, 1],
  [18, 1, 18, 14, 1],
  [20, 1, 22, 18, 1],
  [22, 1, 30, 20, 1],
  [24, 1, 36, 24, 1],
  [26, 1, 44, 28, 1],
  [32, 2, 62, 36, 1],
  [36, 2, 86, 42, 1],
  [40, 2, 114, 48, 1],
  [44, 2, 144, 56, 1],
  [48, 2, 174, 68, 1],
  [52, 2, 204, 42, 2],
  [64, 4, 280, 56, 2],
  [72, 4, 368, 36, 4],
  [80, 4, 456, 48, 4],
  [88, 4, 576, 56, 4],
  [96, 4, 696, 68, 4],
  [104, 4, 816, 56, 6],
  [120, 6, 1050, 68, 6],
  [132, 6, 1304, 62, 8],
];

export const DATAMATRIX_MAX_CODEWORDS = SIZES[SIZES.length - 1]![2];

/* ------------------------------------------------------------- GF(256) ---- */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let v = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = v;
    LOG[v] = i;
    v <<= 1;
    if (v & 0x100) v ^= 0x12d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]!;
}

function mul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a]! + LOG[b]!]!;
}

/** Generator polynomial with roots a^1..a^n, highest power first. */
function generator(n: number): number[] {
  let poly = [1];
  for (let i = 1; i <= n; i++) {
    const next = Array.from({ length: poly.length + 1 }, () => 0);
    for (let j = 0; j < next.length; j++) {
      next[j] = (j < poly.length ? poly[j]! : 0) ^ (j > 0 ? mul(poly[j - 1]!, EXP[i]!) : 0);
    }
    poly = next;
  }
  return poly;
}

function reedSolomon(data: readonly number[], n: number): number[] {
  const gen = generator(n);
  const rem = Array.from({ length: n }, () => 0);
  for (const d of data) {
    const factor = d ^ rem[0]!;
    rem.shift();
    rem.push(0);
    for (let i = 0; i < n; i++) rem[i] = rem[i]! ^ mul(gen[i + 1]!, factor);
  }
  return rem;
}

/* ------------------------------------------------------------ Encoding ---- */

/** Why `value` cannot be a Data Matrix, or null. */
export function checkDataMatrix(value: string): string | null {
  for (const ch of value) {
    if (ch.codePointAt(0)! > 255) {
      return t("inspector.barcode.error.latin1", { name: "Data Matrix", char: ch });
    }
  }
  const count = asciiCodewords(value).length;
  return count > DATAMATRIX_MAX_CODEWORDS
    ? t("inspector.barcode.error.codewords", {
        name: "Data Matrix",
        count: String(count),
        max: String(DATAMATRIX_MAX_CODEWORDS),
      })
    : null;
}

function asciiCodewords(value: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    const next = value.charCodeAt(i + 1);
    if (c >= 48 && c <= 57 && next >= 48 && next <= 57) {
      out.push(130 + (c - 48) * 10 + (next - 48));
      i++;
    } else if (c < 128) {
      out.push(c + 1);
    } else {
      out.push(235, c - 127); // Upper Shift, then the character less 128
    }
  }
  return out;
}

/** Fill to `capacity`: one 129, then the standard's pseudo-random pad. */
function pad(codewords: number[], capacity: number): number[] {
  const out = [...codewords];
  if (out.length < capacity) out.push(129);
  while (out.length < capacity) {
    const position = out.length + 1;
    const pseudo = ((149 * position) % 253) + 1;
    const v = 129 + pseudo;
    out.push(v > 254 ? v - 254 : v);
  }
  return out;
}

/* ----------------------------------------------------------- Placement ---- */

/** The standard's codeword placement into the mapping matrix (data regions joined). */
function place(codewords: readonly number[], rows: number, cols: number): boolean[][] {
  const bits: number[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => -1),
  );

  const module = (row: number, col: number, pos: number, bit: number) => {
    let r = row;
    let c = col;
    if (r < 0) {
      r += rows;
      c += 4 - ((rows + 4) % 8);
    }
    if (c < 0) {
      c += cols;
      r += 4 - ((cols + 4) % 8);
    }
    bits[r]![c] = (codewords[pos]! >> (8 - bit)) & 1;
  };
  const utah = (row: number, col: number, pos: number) => {
    module(row - 2, col - 2, pos, 1);
    module(row - 2, col - 1, pos, 2);
    module(row - 1, col - 2, pos, 3);
    module(row - 1, col - 1, pos, 4);
    module(row - 1, col, pos, 5);
    module(row, col - 2, pos, 6);
    module(row, col - 1, pos, 7);
    module(row, col, pos, 8);
  };
  const corner = (pos: number, cells: readonly (readonly [number, number])[]) =>
    cells.forEach(([r, c], i) => module(r, c, pos, i + 1));

  let pos = 0;
  let row = 4;
  let col = 0;
  do {
    if (row === rows && col === 0) {
      corner(pos++, [
        [rows - 1, 0],
        [rows - 1, 1],
        [rows - 1, 2],
        [0, cols - 2],
        [0, cols - 1],
        [1, cols - 1],
        [2, cols - 1],
        [3, cols - 1],
      ]);
    }
    if (row === rows - 2 && col === 0 && cols % 4 !== 0) {
      corner(pos++, [
        [rows - 3, 0],
        [rows - 2, 0],
        [rows - 1, 0],
        [0, cols - 4],
        [0, cols - 3],
        [0, cols - 2],
        [0, cols - 1],
        [1, cols - 1],
      ]);
    }
    if (row === rows - 2 && col === 0 && cols % 8 === 4) {
      corner(pos++, [
        [rows - 3, 0],
        [rows - 2, 0],
        [rows - 1, 0],
        [0, cols - 2],
        [0, cols - 1],
        [1, cols - 1],
        [2, cols - 1],
        [3, cols - 1],
      ]);
    }
    if (row === rows + 4 && col === 2 && cols % 8 === 0) {
      corner(pos++, [
        [rows - 1, 0],
        [rows - 1, cols - 1],
        [0, cols - 3],
        [0, cols - 2],
        [0, cols - 1],
        [1, cols - 3],
        [1, cols - 2],
        [1, cols - 1],
      ]);
    }
    // Sweep up and to the right...
    do {
      if (row < rows && col >= 0 && bits[row]![col] === -1) utah(row, col, pos++);
      row -= 2;
      col += 2;
    } while (row >= 0 && col < cols);
    row += 1;
    col += 3;
    // ...then down and to the left.
    do {
      if (row >= 0 && col < cols && bits[row]![col] === -1) utah(row, col, pos++);
      row += 2;
      col -= 2;
    } while (row < rows && col >= 0);
    row += 3;
    col += 1;
  } while (row < rows || col < cols);

  // Sizes whose grid leaves the bottom-right corner unfilled get a fixed pattern.
  if (bits[rows - 1]![cols - 1] === -1) {
    bits[rows - 1]![cols - 1] = 1;
    bits[rows - 2]![cols - 2] = 1;
    bits[rows - 1]![cols - 2] = 0;
    bits[rows - 2]![cols - 1] = 0;
  }
  return bits.map((r) => r.map((b) => b === 1));
}

export interface DataMatrixSymbol {
  size: number;
  /** modules[row][col], `true` dark, finder patterns included. */
  modules: boolean[][];
}

export function encodeDataMatrix(value: string): DataMatrixSymbol {
  const error = checkDataMatrix(value);
  if (error) throw new Error(error);
  const data = asciiCodewords(value);
  const spec = SIZES.find((s) => s[2] >= data.length)!;
  const [size, regions, capacity, eccPerBlock, blocks] = spec;

  // Interleave: data codeword i belongs to block i mod blocks, and so do ECC.
  const padded = pad(data, capacity);
  const codewords = [...padded, ...Array.from({ length: eccPerBlock * blocks }, () => 0)];
  for (let b = 0; b < blocks; b++) {
    const blockData = padded.filter((_, i) => i % blocks === b);
    reedSolomon(blockData, eccPerBlock).forEach((ecc, j) => {
      codewords[capacity + b + j * blocks] = ecc;
    });
  }

  const region = (size - 2 * regions) / regions;
  const mapping = place(codewords, region * regions, region * regions);

  // Lay the mapping matrix into regions, each with its finder: solid left and
  // bottom edges, alternating top and right ones.
  const modules: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );
  for (let ry = 0; ry < regions; ry++) {
    for (let rx = 0; rx < regions; rx++) {
      const top = ry * (region + 2);
      const left = rx * (region + 2);
      for (let i = 0; i < region + 2; i++) {
        modules[top + region + 1]![left + i] = true; // bottom: solid
        modules[top + i]![left] = true; // left: solid
        modules[top]![left + i] = i % 2 === 0; // top: alternating
        modules[top + i]![left + region + 1] = (region + 1 - i) % 2 === 0; // right: alternating
      }
      for (let y = 0; y < region; y++) {
        for (let x = 0; x < region; x++) {
          modules[top + 1 + y]![left + 1 + x] = mapping[ry * region + y]![rx * region + x]!;
        }
      }
    }
  }
  return { size, modules };
}
