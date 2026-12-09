/**
 * A small, non-validating XML tokenizer for the parts of .xlsx and .ods files
 * the importer reads.
 *
 * Not DOMParser: it does not exist in the tests' Node environment, and a
 * streaming walk over tags never builds a tree for a sheet of 20,000 rows.
 *
 * Untrusted input, so deliberately dumb: no DTDs (a DOCTYPE is refused, which
 * rules out entity-expansion attacks), only the five predefined entities and
 * numeric character references, no namespaces resolved -- tags are matched by
 * their prefixed name ("table:table-cell"), which is how both formats write
 * them in practice.
 */

export class XmlError extends Error {}

export type XmlEvent =
  | { kind: "open"; name: string; attrs: Record<string, string>; selfClosing: boolean }
  | { kind: "close"; name: string }
  | { kind: "text"; text: string };

const ENTITIES: Record<string, string> = {
  lt: "<",
  gt: ">",
  amp: "&",
  quot: '"',
  apos: "'",
};

export function decodeEntities(text: string): string {
  if (!text.includes("&")) return text;
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (whole, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : "";
    }
    return ENTITIES[body] ?? whole;
  });
}

const ATTR = /([^\s=/>]+)\s*=\s*("([^"]*)"|'([^']*)')/g;

function parseAttrs(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  ATTR.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ATTR.exec(source))) {
    attrs[match[1]!] = decodeEntities(match[3] ?? match[4] ?? "");
  }
  return attrs;
}

/** Walk `xml`, calling `visit` for each tag and run of text. */
export function walkXml(xml: string, visit: (event: XmlEvent) => void): void {
  let i = 0;
  const length = xml.length;
  while (i < length) {
    const lt = xml.indexOf("<", i);
    if (lt < 0) {
      const text = xml.slice(i);
      if (text) visit({ kind: "text", text: decodeEntities(text) });
      break;
    }
    if (lt > i) visit({ kind: "text", text: decodeEntities(xml.slice(i, lt)) });

    if (xml.startsWith("<?", lt)) {
      const end = xml.indexOf("?>", lt);
      if (end < 0) throw new XmlError("unterminated processing instruction");
      i = end + 2;
      continue;
    }
    if (xml.startsWith("<!--", lt)) {
      const end = xml.indexOf("-->", lt);
      if (end < 0) throw new XmlError("unterminated comment");
      i = end + 3;
      continue;
    }
    if (xml.startsWith("<![CDATA[", lt)) {
      const end = xml.indexOf("]]>", lt);
      if (end < 0) throw new XmlError("unterminated CDATA");
      visit({ kind: "text", text: xml.slice(lt + 9, end) });
      i = end + 3;
      continue;
    }
    if (xml.startsWith("<!", lt)) throw new XmlError("document type declarations are not allowed");

    const gt = findTagEnd(xml, lt);
    if (gt < 0) throw new XmlError("unterminated tag");
    const inner = xml.slice(lt + 1, gt);
    if (inner[0] === "/") {
      visit({ kind: "close", name: inner.slice(1).trim() });
    } else {
      const selfClosing = inner.endsWith("/");
      const body = selfClosing ? inner.slice(0, -1) : inner;
      const space = body.search(/\s/);
      const name = space < 0 ? body : body.slice(0, space);
      visit({
        kind: "open",
        name,
        attrs: space < 0 ? {} : parseAttrs(body.slice(space)),
        selfClosing,
      });
      if (selfClosing) visit({ kind: "close", name });
    }
    i = gt + 1;
  }
}

/** The `>` closing the tag that starts at `lt`, skipping any inside quoted attribute values. */
function findTagEnd(xml: string, lt: number): number {
  let quote = "";
  for (let i = lt + 1; i < xml.length; i++) {
    const ch = xml[i];
    if (quote) {
      if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === ">") return i;
  }
  return -1;
}

/** A tag name without its namespace prefix: "x:row" -> "row". */
export function localName(name: string): string {
  const colon = name.indexOf(":");
  return colon < 0 ? name : name.slice(colon + 1);
}
