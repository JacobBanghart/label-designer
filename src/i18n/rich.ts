/**
 * Messages with markup in them: "Read the <link>guide</link> first." keeps a
 * sentence whole for the translator, who can move the link wherever their
 * grammar puts it. Tags are plain names, not nested; `richParts` splits a
 * formatted message into text and tagged chunks, and the caller (react.ts)
 * renders each chunk with the element it names.
 */

export type RichPart = string | { tag: string; text: string };

const TAG = /<([A-Za-z][\w]*)>(.*?)<\/\1>/gs;

export function richParts(message: string): RichPart[] {
  const parts: RichPart[] = [];
  let last = 0;
  for (const match of message.matchAll(TAG)) {
    if (match.index > last) parts.push(message.slice(last, match.index));
    parts.push({ tag: match[1]!, text: match[2]! });
    last = match.index + match[0].length;
  }
  if (last < message.length) parts.push(message.slice(last));
  return parts;
}

/** The tag names a message uses, sorted, for the catalog test. */
export function messageTags(message: string): string[] {
  return richParts(message)
    .flatMap((part) => (typeof part === "string" ? [] : [part.tag]))
    .sort();
}
