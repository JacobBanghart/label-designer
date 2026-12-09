/**
 * A small ICU MessageFormat subset: what this app's messages need, and no more.
 *
 *   {name}                         the parameter, as text (numbers in the
 *                                  locale's format)
 *   {count, number}                a number in the locale's format
 *   {count, plural, =0 {...} one {...} other {...}}
 *                                  plural forms from Intl.PluralRules; `#`
 *                                  inside a form is the number itself
 *   {kind, select, a {...} other {...}}
 *                                  picks by the parameter's text
 *
 * Quoting: an apostrophe directly before `{`, `}` or (inside a plural) `#`
 * starts literal text that runs to the next apostrophe, so '{{column}}' is the
 * literal "{{column}}". Any other apostrophe is just an apostrophe.
 *
 * Parsing throws on a malformed pattern; the catalog test parses every message
 * of every locale, so a broken translation fails the build, not the user.
 */

export type MessageNode =
  | string
  | { kind: "pound" }
  | { kind: "simple" | "number"; arg: string }
  | { kind: "plural" | "select"; arg: string; options: Record<string, MessageNode[]> };

export type ArgKind = "simple" | "number" | "plural" | "select";

export type MessageParams = Readonly<Record<string, string | number>>;

function fail(pattern: string, at: number, what: string): never {
  throw new SyntaxError(`${what} at ${at} in message: ${pattern}`);
}

function parseNodes(src: string, start: number, inPlural: boolean): [MessageNode[], number] {
  const nodes: MessageNode[] = [];
  let text = "";
  let pos = start;
  const flush = () => {
    if (text !== "") nodes.push(text);
    text = "";
  };
  while (pos < src.length) {
    const ch = src[pos]!;
    if (ch === "'") {
      const next = src[pos + 1];
      if (next === "{" || next === "}" || (inPlural && next === "#")) {
        const end = src.indexOf("'", pos + 1);
        const stop = end === -1 ? src.length : end;
        text += src.slice(pos + 1, stop);
        pos = stop + 1;
        continue;
      }
      text += ch;
      pos++;
      continue;
    }
    if (ch === "{") {
      flush();
      const [node, after] = parseArg(src, pos + 1, inPlural);
      nodes.push(node);
      pos = after;
      continue;
    }
    if (ch === "}") break;
    if (ch === "#" && inPlural) {
      flush();
      nodes.push({ kind: "pound" });
      pos++;
      continue;
    }
    text += ch;
    pos++;
  }
  flush();
  return [nodes, pos];
}

function skipSpace(src: string, pos: number): number {
  while (pos < src.length && /\s/.test(src[pos]!)) pos++;
  return pos;
}

/** Parses after an opening `{`; returns the node and the position after its `}`. */
function parseArg(src: string, start: number, inPlural: boolean): [MessageNode, number] {
  let pos = start;
  const nameEnd = src.slice(pos).search(/[,}]/);
  if (nameEnd === -1) fail(src, pos, "Unclosed argument");
  const arg = src.slice(pos, pos + nameEnd).trim();
  if (!/^[A-Za-z_][\w]*$/.test(arg)) fail(src, pos, `Bad argument name "${arg}"`);
  pos += nameEnd;
  if (src[pos] === "}") return [{ kind: "simple", arg }, pos + 1];

  pos++; // the comma
  const typeEnd = src.slice(pos).search(/[,}]/);
  if (typeEnd === -1) fail(src, pos, "Unclosed argument");
  const type = src.slice(pos, pos + typeEnd).trim();
  pos += typeEnd;
  if (type === "number") {
    if (src[pos] !== "}") fail(src, pos, "Number arguments take no style");
    return [{ kind: "number", arg }, pos + 1];
  }
  if (type !== "plural" && type !== "select") fail(src, pos, `Unknown argument type "${type}"`);
  if (src[pos] !== ",") fail(src, pos, `Expected options for ${type}`);
  pos++;

  const options: Record<string, MessageNode[]> = {};
  for (;;) {
    pos = skipSpace(src, pos);
    if (pos >= src.length) fail(src, pos, "Unclosed options");
    if (src[pos] === "}") break;
    const keyEnd = src.slice(pos).search(/[\s{]/);
    if (keyEnd <= 0) fail(src, pos, "Expected an option name");
    const key = src.slice(pos, pos + keyEnd);
    pos = skipSpace(src, pos + keyEnd);
    if (src[pos] !== "{") fail(src, pos, `Expected { after "${key}"`);
    const [nodes, after] = parseNodes(src, pos + 1, inPlural || type === "plural");
    if (src[after] !== "}") fail(src, after, `Unclosed option "${key}"`);
    if (key in options) fail(src, pos, `Duplicate option "${key}"`);
    options[key] = nodes;
    pos = after + 1;
  }
  if (!("other" in options)) fail(src, pos, `${type} needs an "other" option`);
  return [{ kind: type, arg, options }, pos + 1];
}

export function parseMessage(pattern: string): MessageNode[] {
  const [nodes, end] = parseNodes(pattern, 0, false);
  if (end !== pattern.length) fail(pattern, end, "Unmatched }");
  return nodes;
}

/** Every argument a message reads, with how it reads it. */
export function messageArgs(nodes: readonly MessageNode[], into = new Map<string, ArgKind>()) {
  for (const node of nodes) {
    if (typeof node === "string" || node.kind === "pound") continue;
    into.set(node.arg, node.kind);
    if (node.kind === "plural" || node.kind === "select") {
      for (const option of Object.values(node.options)) messageArgs(option, into);
    }
  }
  return into;
}

const numberFormats = new Map<string, Intl.NumberFormat>();
const pluralRules = new Map<string, Intl.PluralRules>();

export function numberFormat(locale: string): Intl.NumberFormat {
  let format = numberFormats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 });
    numberFormats.set(locale, format);
  }
  return format;
}

function plural(locale: string, value: number): string {
  let rules = pluralRules.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    pluralRules.set(locale, rules);
  }
  return rules.select(value);
}

function show(value: string | number | undefined, locale: string): string {
  if (value === undefined) return "";
  return typeof value === "number" ? numberFormat(locale).format(value) : value;
}

export function formatNodes(
  nodes: readonly MessageNode[],
  params: MessageParams,
  locale: string,
  pound?: number,
): string {
  let out = "";
  for (const node of nodes) {
    if (typeof node === "string") {
      out += node;
    } else if (node.kind === "pound") {
      out += pound === undefined ? "#" : numberFormat(locale).format(pound);
    } else if (node.kind === "simple") {
      out += show(params[node.arg], locale);
    } else if (node.kind === "number") {
      out += numberFormat(locale).format(Number(params[node.arg]));
    } else if (node.kind === "plural") {
      const value = Number(params[node.arg]);
      const chosen =
        node.options[`=${value}`] ?? node.options[plural(locale, value)] ?? node.options.other!;
      out += formatNodes(chosen, params, locale, value);
    } else if (node.kind === "select") {
      const key = String(params[node.arg]);
      out += formatNodes(node.options[key] ?? node.options.other!, params, locale, pound);
    }
  }
  return out;
}

const parsed = new Map<string, MessageNode[]>();

/** Formats one message pattern. Parses each distinct pattern once. */
export function formatMessage(pattern: string, params: MessageParams, locale: string): string {
  let nodes = parsed.get(pattern);
  if (!nodes) {
    nodes = parseMessage(pattern);
    parsed.set(pattern, nodes);
  }
  return formatNodes(nodes, params, locale);
}
