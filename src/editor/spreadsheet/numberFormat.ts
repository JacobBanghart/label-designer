/**
 * Spreadsheet number formats: a number cell as the user sees it.
 *
 * An .xlsx stores 45658 and a format code, not "1/1/2025"; the importer has to
 * apply the code itself, or a column of dates arrives as five-digit numbers
 * and a column of ZIP codes formatted "00000" loses its leading zeros. (An
 * .ods stores the displayed text too, so it never comes here.)
 *
 * Covers what label data actually uses: General, fixed decimals, thousands
 * separators, percent, scientific, literal text and padding ("00000",
 * "(000) 000-0000"), currency symbols, sections for negatives and zero, and
 * dates and times including elapsed hours. Fractions and conditional sections
 * beyond a single comparison fall back to General: a plain number is better
 * than a wrong one.
 *
 * Reference: ECMA-376 Part 1, 18.8.30 (numFmt) and 18.8.31 (built-in formats).
 */

export interface FormatOptions {
  /** The workbook counts days from 1904 (old Mac Excel) rather than 1900. */
  date1904?: boolean;
  /** BCP 47 locale for the locale-dependent built-in short date (format 14). */
  locale?: string;
}

/** ECMA-376 18.8.30's built-in formats, as Excel shows them in en-US. */
const BUILT_IN: Record<number, string> = {
  0: "General",
  1: "0",
  2: "0.00",
  3: "#,##0",
  4: "#,##0.00",
  5: '"$"#,##0_);\\("$"#,##0\\)',
  6: '"$"#,##0_);[Red]\\("$"#,##0\\)',
  7: '"$"#,##0.00_);\\("$"#,##0.00\\)',
  8: '"$"#,##0.00_);[Red]\\("$"#,##0.00\\)',
  9: "0%",
  10: "0.00%",
  11: "0.00E+00",
  12: "# ?/?",
  13: "# ??/??",
  14: "m/d/yyyy",
  15: "d-mmm-yy",
  16: "d-mmm",
  17: "mmm-yy",
  18: "h:mm AM/PM",
  19: "h:mm:ss AM/PM",
  20: "h:mm",
  21: "h:mm:ss",
  22: "m/d/yyyy h:mm",
  37: "#,##0 ;(#,##0)",
  38: "#,##0 ;[Red](#,##0)",
  39: "#,##0.00;(#,##0.00)",
  40: "#,##0.00;[Red](#,##0.00)",
  45: "mm:ss",
  46: "[h]:mm:ss",
  47: "mmss.0",
  48: "##0.0E+0",
  49: "@",
};

/** The format code for a built-in id; unknown (locale-specific) ids read as General. */
export function builtInFormat(id: number): string {
  return BUILT_IN[id] ?? "General";
}

/** True for the built-in ids that are dates even when a sheet omits the code. */
export function isLocaleShortDate(id: number): boolean {
  return id === 14;
}

/*
 * ---------------------------------------------------------------------------
 * General.
 * ---------------------------------------------------------------------------
 */

/** Excel's General: whole numbers as typed, others to about 10 significant digits. */
export function formatGeneral(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (Number.isInteger(value) && abs < 1e11) return String(value);
  if (abs >= 1e11 || abs < 1e-9) {
    const [mantissa, exponent] = value.toExponential(5).split("e");
    const trimmed = mantissa!.replace(/\.?0+$/, "");
    const exp = Number(exponent);
    return `${trimmed}E${exp < 0 ? "-" : "+"}${String(Math.abs(exp)).padStart(2, "0")}`;
  }
  return String(Number(value.toPrecision(10)));
}

/*
 * ---------------------------------------------------------------------------
 * Sections and tokens.
 * ---------------------------------------------------------------------------
 */

/** Split on ';' outside quotes, escapes and brackets. */
function splitSections(code: string): string[] {
  const sections: string[] = [];
  let current = "";
  for (let i = 0; i < code.length; i++) {
    const ch = code[i]!;
    if (ch === '"') {
      const end = code.indexOf('"', i + 1);
      const stop = end < 0 ? code.length : end;
      current += code.slice(i, stop + 1);
      i = stop;
    } else if (ch === "\\" || ch === "_" || ch === "*") {
      current += code.slice(i, i + 2);
      i++;
    } else if (ch === "[") {
      const end = code.indexOf("]", i);
      const stop = end < 0 ? code.length : end;
      current += code.slice(i, stop + 1);
      i = stop;
    } else if (ch === ";") {
      sections.push(current);
      current = "";
    } else current += ch;
  }
  sections.push(current);
  return sections;
}

type Token = { lit: string } | { code: string };

/**
 * Tokens of one section: literal text (quoted, escaped, padding, currency) and
 * format characters, one per token. Colours and locale tags are dropped.
 */
function tokenize(section: string): { tokens: Token[]; condition: string | null } {
  const tokens: Token[] = [];
  let condition: string | null = null;
  for (let i = 0; i < section.length; i++) {
    const ch = section[i]!;
    if (ch === '"') {
      const end = section.indexOf('"', i + 1);
      const stop = end < 0 ? section.length : end;
      tokens.push({ lit: section.slice(i + 1, stop) });
      i = stop;
    } else if (ch === "\\") {
      tokens.push({ lit: section[i + 1] ?? "" });
      i++;
    } else if (ch === "_") {
      // Space the width of the next character: a plain space reads the same.
      tokens.push({ lit: " " });
      i++;
    } else if (ch === "*") {
      // Repeat-to-fill has no width to fill here.
      i++;
    } else if (ch === "[") {
      const end = section.indexOf("]", i);
      const stop = end < 0 ? section.length : end;
      const body = section.slice(i + 1, stop);
      if (body.startsWith("$")) {
        // [$€-407]: the symbol before the dash; [$-409] is a locale alone.
        const symbol = body.slice(1).split("-")[0] ?? "";
        if (symbol) tokens.push({ lit: symbol });
      } else if (/^(h+|m+|s+)$/i.test(body)) {
        tokens.push({ code: `[${body.toLowerCase()}]` });
      } else if (/^[<>=]/.test(body)) {
        condition = body;
      }
      // Anything else is a colour: ignored.
      i = stop;
    } else if (/^(AM\/PM|A\/P)/i.test(section.slice(i))) {
      const match = /^(AM\/PM|A\/P)/i.exec(section.slice(i))![0];
      tokens.push({ code: match.toUpperCase() });
      i += match.length - 1;
    } else if (/[0#?.,%Ee/@]/.test(ch) && !(ch === "E" || ch === "e")) {
      tokens.push({ code: ch });
    } else if ((ch === "E" || ch === "e") && /[+-]/.test(section[i + 1] ?? "")) {
      tokens.push({ code: `E${section[i + 1]}` });
      i++;
    } else if (/[ymdhs]/i.test(ch)) {
      let run = ch;
      while (section[i + 1]?.toLowerCase() === ch.toLowerCase()) run += section[++i];
      tokens.push({ code: run.toLowerCase() });
    } else if (ch === "g" || ch === "G") {
      if (/^general/i.test(section.slice(i))) {
        tokens.push({ code: "General" });
        i += 6;
      } else tokens.push({ lit: ch });
    } else tokens.push({ lit: ch });
  }
  return { tokens, condition };
}

function isDateToken(token: Token): boolean {
  return "code" in token && /^(\[?[ymdhs]+\]?|AM\/PM|A\/P)$/.test(token.code);
}

function testCondition(condition: string, value: number): boolean {
  const match = /^(<=|>=|<>|<|>|=)\s*(-?[\d.]+)$/.exec(condition);
  if (!match) return false;
  const limit = Number(match[2]);
  switch (match[1]) {
    case "<":
      return value < limit;
    case "<=":
      return value <= limit;
    case ">":
      return value > limit;
    case ">=":
      return value >= limit;
    case "=":
      return value === limit;
    default:
      return value !== limit;
  }
}

/*
 * ---------------------------------------------------------------------------
 * Formatting.
 * ---------------------------------------------------------------------------
 */

/** Format `value` with format `code`, as a spreadsheet would show it. */
export function formatNumber(value: number, code: string, options: FormatOptions = {}): string {
  if (!Number.isFinite(value)) return String(value);
  if (code.trim() === "" || /^general$/i.test(code.trim())) return formatGeneral(value);

  const sections = splitSections(code).map(tokenize);
  // Text-only sections ("@") never format a number.
  const numeric = sections.filter((s) => !s.tokens.some((t) => "code" in t && t.code === "@"));
  if (numeric.length === 0) return formatGeneral(value);

  let section = numeric[0]!;
  let signed = true;
  const conditional = numeric.some((s) => s.condition);
  if (conditional) {
    const hit = numeric.find((s) => s.condition && testCondition(s.condition, value));
    section = hit ?? numeric.find((s) => !s.condition) ?? numeric[0]!;
    // A matched condition's section carries its own sign, as a negative section does.
    signed = !hit && value < 0;
  } else if (value < 0 && numeric.length >= 2) {
    section = numeric[1]!;
    signed = false;
  } else if (value === 0 && numeric.length >= 3) {
    section = numeric[2]!;
  }

  const { tokens } = section;
  if (tokens.some((t) => "code" in t && t.code === "General")) {
    const rest = tokens.map((t) => ("lit" in t ? t.lit : t.code === "General" ? "\0" : ""));
    const general = formatGeneral(signed ? value : Math.abs(value));
    return rest.join("").replace("\0", general);
  }
  if (tokens.some(isDateToken)) {
    if (value < 0) return formatGeneral(value);
    return formatDate(value, tokens, options);
  }
  const shown = signed ? value : Math.abs(value);
  return formatDigits(shown, tokens);
}

/**
 * Format a number cell given a style's number format id and, for custom ids,
 * its code. Format 14 (short date) follows `locale` when one is given.
 */
export function formatCell(
  value: number,
  formatId: number,
  customCode: string | undefined,
  options: FormatOptions = {},
): string {
  if (isLocaleShortDate(formatId) && options.locale && !/^en-US$/i.test(options.locale)) {
    if (value < 0) return formatGeneral(value);
    const date = serialToDate(value, options.date1904 ?? false);
    try {
      return new Intl.DateTimeFormat(options.locale, {
        year: "numeric",
        month: "numeric",
        day: "numeric",
        timeZone: "UTC",
      }).format(date);
    } catch {
      // An unusable locale falls through to the en-US code.
    }
  }
  return formatNumber(value, customCode ?? builtInFormat(formatId), options);
}

/*
 * ---------------------------------------------------------------------------
 * Digits.
 * ---------------------------------------------------------------------------
 */

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function formatDigits(value: number, tokens: Token[]): string {
  const codes = tokens.flatMap((t, index) => ("code" in t ? [{ code: t.code, index }] : []));
  if (codes.some((c) => c.code === "/")) return formatGeneral(value);

  const negative = value < 0;
  let abs = Math.abs(value);
  const percents = codes.filter((c) => c.code === "%").length;
  abs *= 100 ** percents;

  const isDigit = (code: string) => code === "0" || code === "#" || code === "?";
  const exponentAt = codes.findIndex((c) => c.code === "E+" || c.code === "E-");
  const mantissaCodes = exponentAt < 0 ? codes : codes.slice(0, exponentAt);
  const digitIndexes = mantissaCodes.filter((c) => isDigit(c.code)).map((c) => c.index);
  if (digitIndexes.length === 0 && exponentAt < 0) {
    // Literal-only format ("Yes"): the literals, then any %.
    return tokens.map((t) => ("lit" in t ? t.lit : t.code === "%" ? "%" : "")).join("");
  }
  const lastDigit = digitIndexes[digitIndexes.length - 1] ?? -1;
  const pointAt = mantissaCodes.find((c) => c.code === ".")?.index ?? -1;

  // Commas after the last digit placeholder scale by 1000 each; one among
  // the integer placeholders turns on grouping.
  let grouping = false;
  for (const c of mantissaCodes) {
    if (c.code !== ",") continue;
    if (c.index > lastDigit && (pointAt < 0 || c.index > pointAt)) abs /= 1000;
    else if (pointAt < 0 || c.index < pointAt) grouping = true;
  }

  const intSlots = digitIndexes.filter((i) => pointAt < 0 || i < pointAt);
  const decSlots = digitIndexes.filter((i) => pointAt >= 0 && i > pointAt);
  const slot = new Map<number, string>();

  let exponentText = "";
  if (exponentAt >= 0) {
    // Scientific: as many integer digits as the integer placeholders, at least one.
    const intCount = Math.max(1, intSlots.length);
    let exponent = abs === 0 ? 0 : Math.floor(Math.log10(abs));
    // "##0.0E+0" is engineering notation: exponent a multiple of the integer count.
    exponent = intCount > 1 ? Math.floor(exponent / intCount) * intCount : exponent;
    let mantissa = abs === 0 ? 0 : abs / 10 ** exponent;
    if (Number(mantissa.toFixed(decSlots.length)) >= 10 ** intCount) {
      exponent += intCount;
      mantissa /= 10 ** intCount;
    }
    abs = mantissa;
    const expCode = codes[exponentAt]!.code;
    const expDigits = codes.slice(exponentAt + 1).filter((c) => isDigit(c.code)).length;
    const sign = exponent < 0 ? "-" : expCode === "E+" ? "+" : "";
    exponentText = `E${sign}${String(Math.abs(exponent)).padStart(expDigits, "0")}`;
  }

  const fixed = abs.toFixed(Math.min(20, decSlots.length));
  const [intPart = "0", decPart = ""] = fixed.split(".");
  let intDigits = intPart === "0" ? "" : intPart;

  // Integer placeholders, filled right to left; extra digits go to the leftmost.
  if (grouping && intSlots.length > 0) {
    const minimum = intSlots.filter((i) => (tokens[i] as { code: string }).code === "0").length;
    intDigits = groupThousands(intDigits.padStart(minimum, "0"));
    intSlots.forEach((i, n) => slot.set(i, n === 0 ? intDigits : ""));
  } else {
    let remaining = intDigits;
    for (let n = intSlots.length - 1; n >= 0; n--) {
      const i = intSlots[n]!;
      const code = (tokens[i] as { code: string }).code;
      if (n === 0) {
        slot.set(i, remaining || (code === "0" ? "0" : code === "?" ? " " : ""));
      } else if (remaining) {
        slot.set(i, remaining.slice(-1));
        remaining = remaining.slice(0, -1);
      } else slot.set(i, code === "0" ? "0" : code === "?" ? " " : "");
    }
  }

  // Decimal placeholders, left to right; trailing zeros under # vanish.
  const decimals = decPart.split("");
  for (let n = decSlots.length - 1; n >= 0; n--) {
    const code = (tokens[decSlots[n]!] as { code: string }).code;
    if (decimals[n] !== "0" || code === "0") break;
    decimals[n] = code === "?" ? " " : "";
  }
  decSlots.forEach((i, n) => slot.set(i, decimals[n] ?? ""));

  const out: string[] = [];
  const stop = exponentAt >= 0 ? codes[exponentAt]!.index : tokens.length;
  for (let i = 0; i < stop; i++) {
    const token = tokens[i]!;
    if ("lit" in token) out.push(token.lit);
    else if (slot.has(i)) out.push(slot.get(i)!);
    else if (token.code === ".") out.push(".");
    else if (token.code === "%") out.push("%");
  }
  let text = out.join("") + exponentText;
  if (exponentAt >= 0) {
    for (const token of tokens.slice(stop + 1)) if ("lit" in token) text += token.lit;
  }
  const isZero = !/[1-9]/.test(text.replace(exponentText, ""));
  return negative && !isZero ? `-${text}` : text;
}

/*
 * ---------------------------------------------------------------------------
 * Dates and times.
 * ---------------------------------------------------------------------------
 */

const MS_PER_DAY = 86_400_000;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/**
 * A serial date as a UTC Date. The 1900 system counts 1900-02-29, a day that
 * never existed (Lotus 1-2-3's bug, kept for compatibility): serial 60 is that
 * day, and every later serial is one day ahead of the calendar.
 */
export function serialToDate(serial: number, date1904: boolean): Date {
  if (date1904) return new Date(Date.UTC(1904, 0, 1) + serial * MS_PER_DAY);
  const days = serial < 60 ? serial : serial - 1;
  return new Date(Date.UTC(1899, 11, 31) + days * MS_PER_DAY);
}

function formatDate(serial: number, tokens: Token[], options: FormatOptions): string {
  const fractionDigits = (() => {
    // "ss.0": the 0s after a seconds code and a point are fractional seconds.
    for (let i = 0; i < tokens.length - 1; i++) {
      const token = tokens[i]!;
      if ("code" in token && /^s+$/.test(token.code)) {
        const next = tokens[i + 1]!;
        if ("code" in next && next.code === ".") {
          let n = 0;
          while (tokens[i + 2 + n] && (tokens[i + 2 + n] as { code?: string }).code === "0") n++;
          return n;
        }
      }
    }
    return 0;
  })();
  const scale = 10 ** fractionDigits;
  // Round to the shown precision once, so 23:59:59.6 shows as the next day.
  const totalUnits = Math.round(serial * 86_400 * scale);
  const roundedSerial = totalUnits / (86_400 * scale);
  const date = serialToDate(Math.floor(roundedSerial), options.date1904 ?? false);
  const unitsInDay = totalUnits - Math.floor(roundedSerial) * 86_400 * scale;
  const secondsInDay = Math.floor(unitsInDay / scale);
  const fraction = unitsInDay % scale;
  const hours = Math.floor(secondsInDay / 3600);
  const minutes = Math.floor((secondsInDay % 3600) / 60);
  const seconds = secondsInDay % 60;
  const totalSeconds = Math.floor(totalUnits / scale);
  const twelveHour = tokens.some((t) => "code" in t && /^(AM\/PM|A\/P)$/.test(t.code));

  // Is the m at `index` minutes? After an h, or before an s.
  const codeAt = (i: number) => {
    const t = tokens[i];
    return t && "code" in t ? t.code : null;
  };
  const isMinutes = (index: number) => {
    for (let i = index - 1; i >= 0; i--) {
      const code = codeAt(i);
      if (code === null) continue;
      if (/^\[?h+\]?$/.test(code)) return true;
      if (/^[ymds]+$/.test(code) || code === "." || code === "0") break;
    }
    for (let i = index + 1; i < tokens.length; i++) {
      const code = codeAt(i);
      if (code === null) continue;
      if (/^\[?s+\]?$/.test(code)) return true;
      if (/^[ymdh]+$/.test(code)) break;
    }
    return false;
  };

  const pad = (n: number, width: number) => String(n).padStart(width, "0");
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if ("lit" in token) {
      out.push(token.lit);
      continue;
    }
    const code = token.code;
    if (code === ".") {
      out.push(fractionDigits > 0 ? `.${pad(fraction, fractionDigits)}` : ".");
      if (fractionDigits > 0) i += fractionDigits;
      continue;
    }
    if (/^y+$/.test(code)) {
      const year = date.getUTCFullYear();
      out.push(code.length <= 2 ? pad(year % 100, 2) : String(year));
    } else if (/^m+$/.test(code)) {
      if (code.length <= 2 && isMinutes(i)) out.push(pad(minutes, code.length));
      else {
        const month = date.getUTCMonth();
        if (code.length === 1) out.push(String(month + 1));
        else if (code.length === 2) out.push(pad(month + 1, 2));
        else if (code.length === 3) out.push(MONTHS[month]!.slice(0, 3));
        else if (code.length === 5) out.push(MONTHS[month]![0]!);
        else out.push(MONTHS[month]!);
      }
    } else if (/^d+$/.test(code)) {
      if (code.length <= 2) out.push(pad(date.getUTCDate(), code.length));
      else if (code.length === 3) out.push(DAYS[date.getUTCDay()]!.slice(0, 3));
      else out.push(DAYS[date.getUTCDay()]!);
    } else if (/^h+$/.test(code)) {
      const h = twelveHour ? hours % 12 || 12 : hours;
      out.push(pad(h, Math.min(2, code.length)));
    } else if (/^s+$/.test(code)) {
      out.push(pad(seconds, Math.min(2, code.length)));
    } else if (/^\[h+\]$/.test(code)) {
      out.push(pad(Math.floor(totalSeconds / 3600), code.length - 2));
    } else if (/^\[m+\]$/.test(code)) {
      out.push(pad(Math.floor(totalSeconds / 60), code.length - 2));
    } else if (/^\[s+\]$/.test(code)) {
      out.push(pad(totalSeconds, code.length - 2));
    } else if (code === "AM/PM") out.push(hours < 12 ? "AM" : "PM");
    else if (code === "A/P") out.push(hours < 12 ? "A" : "P");
    else if (code === "0") out.push("0");
    else out.push(code);
  }
  return out.join("");
}
