/**
 * Label links: a whole label design carried in the editor's address,
 * `/app#label=<payload>`, so an AI agent (or a script, or a person) can hand
 * someone a label to check and print without a server in between. Everything
 * after `#` stays in the browser: it is never sent to the server.
 *
 * The payload is one of:
 *
 * - base64url (RFC 4648 section 5, padding optional) of the design's UTF-8
 *   JSON, exactly what Export → JSON writes; or
 * - `z.` then base64url of that JSON compressed with raw DEFLATE (RFC 1951,
 *   what `CompressionStream("deflate-raw")` and zlib's deflateRaw make).
 *
 * "." is not a base64url character, so the prefix cannot be mistaken for the
 * start of a plain payload. The decoded JSON may be at most
 * MAX_LINK_JSON_BYTES; compressed input is inflated in a stream and dropped
 * the moment it passes that, so a small link cannot expand into a huge one.
 *
 * Decoding only yields JSON text. Whether it is a label design is decided by
 * parseLabelFile, the same check an imported .json file goes through.
 *
 * A link may also carry merge data for the label: `#label=...&data=...`,
 * where the data payload is encoded the same way and holds CSV text, read by
 * the same parser (and so held to the same rules) as an imported .csv file.
 * It has its own cap of MAX_LINK_JSON_BYTES. Data without a label is refused.
 *
 * docs/agents.md documents the format for people writing links.
 */

/** The fragment parameter a label link uses: `#label=...`. */
export const LINK_PARAM = "label";

/** The fragment parameter for a label link's merge data, as CSV: `&data=...`. */
export const DATA_PARAM = "data";

/** Marks a compressed payload. */
export const COMPRESSED_PREFIX = "z.";

/**
 * The most decoded JSON a link may carry: 256 KB. Plenty for a design of
 * text, shapes and barcodes (the 4x6 example is 3 KB, and its compressed
 * link under 1 KB); a design with large images belongs in a file. Links that
 * long already stop working in many chat apps and mail clients.
 */
export const MAX_LINK_JSON_BYTES = 256 * 1024;

/**
 * The longest payload worth decoding: a plain one at the cap, with room for
 * padding and the prefix. Deflate can only grow incompressible input by a few
 * bytes per block, so any compressed payload under the cap fits too.
 */
const MAX_PAYLOAD_CHARS = Math.ceil(((MAX_LINK_JSON_BYTES + 1024) * 4) / 3) + 4;

const BASE64URL = /^[A-Za-z0-9_-]*={0,2}$/;

export type LinkProblem = "damaged" | "tooLarge" | "unsupported";

export type LinkPayloadResult = { ok: true; json: string } | { ok: false; problem: LinkProblem };

/**
 * The payload of a label link's fragment (`location.hash`, with or without
 * its `#`), or null when the fragment is not a label link at all.
 */
export function labelLinkPayload(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return params.get(LINK_PARAM);
}

/**
 * The payload of a label link's merge data (`&data=...`), or null when it has
 * none. Only meaningful alongside a label: see labelLinkPayload.
 */
export function labelLinkData(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  return params.get(DATA_PARAM);
}

/**
 * The fragment with the label link's parameters (the label and its data)
 * removed, others kept, with its `#`, or "".
 */
export function withoutLabelLink(hash: string): string {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  params.delete(LINK_PARAM);
  params.delete(DATA_PARAM);
  const rest = params.toString();
  return rest === "" ? "" : `#${rest}`;
}

function fromBase64Url(text: string): Uint8Array | null {
  if (!BASE64URL.test(text)) return null;
  const base64 = text.replace(/=+$/, "").replace(/-/g, "+").replace(/_/g, "/");
  // A single leftover character cannot be a whole byte.
  if (base64.length % 4 === 1) return null;
  try {
    const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  // In slices: String.fromCharCode(...bytes) overflows the stack on big input.
  for (let at = 0; at < bytes.length; at += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Inflates raw DEFLATE, stopping as soon as the output passes `cap` bytes. */
async function inflate(
  bytes: Uint8Array<ArrayBuffer>,
  cap: number,
): Promise<Uint8Array | LinkProblem> {
  if (typeof DecompressionStream === "undefined") return "unsupported";
  let stream: ReadableStream<Uint8Array>;
  try {
    stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  } catch {
    // A browser with DecompressionStream but not its "deflate-raw" format.
    return "unsupported";
  }
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > cap) {
        await reader.cancel().catch(() => undefined);
        return "tooLarge";
      }
      chunks.push(value);
    }
  } catch {
    return "damaged";
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.byteLength;
  }
  return out;
}

/**
 * Turns a label link's payload back into the text it carries: the label's
 * JSON, or the CSV of its data. Never throws.
 */
export async function decodeLabelPayload(payload: string): Promise<LinkPayloadResult> {
  if (payload.length > MAX_PAYLOAD_CHARS) return { ok: false, problem: "tooLarge" };
  const compressed = payload.startsWith(COMPRESSED_PREFIX);
  const raw = fromBase64Url(compressed ? payload.slice(COMPRESSED_PREFIX.length) : payload);
  if (raw === null || raw.length === 0) return { ok: false, problem: "damaged" };

  let bytes: Uint8Array;
  if (compressed) {
    const inflated = await inflate(raw as Uint8Array<ArrayBuffer>, MAX_LINK_JSON_BYTES);
    if (typeof inflated === "string") return { ok: false, problem: inflated };
    bytes = inflated;
  } else {
    if (raw.length > MAX_LINK_JSON_BYTES) return { ok: false, problem: "tooLarge" };
    bytes = raw;
  }

  try {
    return { ok: true, json: new TextDecoder("utf-8", { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, problem: "damaged" };
  }
}

/**
 * The payload for a design's JSON (or its data's CSV), compressed unless
 * `compress` is false. Refuses text over the cap, which no link could open.
 */
export async function encodeLabelPayload(json: string, compress = true): Promise<string> {
  const bytes = new TextEncoder().encode(json);
  if (bytes.length > MAX_LINK_JSON_BYTES) {
    throw new RangeError(
      `The design is ${bytes.length} bytes; a label link carries at most ${MAX_LINK_JSON_BYTES}.`,
    );
  }
  if (!compress) return toBase64Url(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const deflated = new Uint8Array(await new Response(stream).arrayBuffer());
  return COMPRESSED_PREFIX + toBase64Url(deflated);
}

/** Which part of a link a problem is with: its label or its merge data. */
export type LinkPart = "label" | "data";

export type LabelLinkResult =
  | { ok: true; json: string; csv: string | null }
  | { ok: false; part: LinkPart; problem: LinkProblem }
  | { ok: false; part: "data"; problem: "withoutLabel" };

/**
 * Decodes a whole label link from its fragment: the label's JSON and, when the
 * link has any, its data's CSV. Null when the fragment is not a label link.
 * A link is all or nothing: if either part cannot be read, neither is used.
 * Never throws.
 */
export async function decodeLabelLink(hash: string): Promise<LabelLinkResult | null> {
  const label = labelLinkPayload(hash);
  const data = labelLinkData(hash);
  if (label === null && data === null) return null;
  if (label === null) return { ok: false, part: "data", problem: "withoutLabel" };
  const json = await decodeLabelPayload(label);
  if (!json.ok) return { ok: false, part: "label", problem: json.problem };
  if (data === null) return { ok: true, json: json.json, csv: null };
  const csv = await decodeLabelPayload(data);
  if (!csv.ok) return { ok: false, part: "data", problem: csv.problem };
  return { ok: true, json: json.json, csv: csv.json };
}
