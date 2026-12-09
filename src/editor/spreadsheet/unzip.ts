/**
 * Minimal zip reader for spreadsheet files (.xlsx, .ods), with limits.
 *
 * The other half of core/zip.ts: a bounded, well-specified format, smaller to
 * read ourselves than to depend on. Inflating uses the platform's
 * DecompressionStream("deflate-raw"), in every current browser and Node, so
 * no inflater ships in the bundle.
 *
 * A spreadsheet is untrusted input. A zip bomb (a few KB that inflates to
 * gigabytes) is the obvious attack, so every entry is inflated against a hard
 * byte budget and the stream is cancelled the moment it is exceeded, whatever
 * size the header claims. Only the entries the caller asks for are inflated.
 *
 * Format reference: PKWARE APPNOTE.TXT, 4.3.7 (local file header), 4.3.12
 * (central directory header), 4.3.16 (end of central directory). No zip64:
 * nothing this reader accepts is anywhere near 4 GiB.
 */

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_CENTRAL_DIR = 0x06054b50;
const END_SIZE = 22;
const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;
const FLAG_ENCRYPTED = 0x0001;

export class ZipError extends Error {}

export interface ZipEntryInfo {
  name: string;
  method: number;
  flags: number;
  compressedSize: number;
  size: number;
  localHeaderOffset: number;
}

export interface ZipReader {
  readonly names: readonly string[];
  has(name: string): boolean;
  /** The entry's bytes, or null if absent. Throws ZipError past `maxBytes`. */
  read(name: string, maxBytes: number): Promise<Uint8Array | null>;
  /** The entry as UTF-8 text (BOM dropped), or null if absent. */
  readText(name: string, maxBytes: number): Promise<string | null>;
}

/** Maximum entries in an archive; a spreadsheet has a few dozen. */
const MAX_ENTRIES = 10_000;

export function openZip(bytes: Uint8Array): ZipReader {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // The end record is in the last 22 + 65,535 (comment) bytes.
  let end = -1;
  for (let i = bytes.length - END_SIZE; i >= Math.max(0, bytes.length - END_SIZE - 0xffff); i--) {
    if (view.getUint32(i, true) === END_OF_CENTRAL_DIR) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new ZipError("not a zip archive");

  const count = view.getUint16(end + 10, true);
  const dirSize = view.getUint32(end + 12, true);
  const dirOffset = view.getUint32(end + 16, true);
  if (count > MAX_ENTRIES) throw new ZipError("too many entries");
  if (dirOffset + dirSize > bytes.length) throw new ZipError("truncated archive");

  const decoder = new TextDecoder("utf-8");
  const entries = new Map<string, ZipEntryInfo>();
  let at = dirOffset;
  for (let n = 0; n < count; n++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== CENTRAL_HEADER) {
      throw new ZipError("corrupt central directory");
    }
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    entries.set(name, {
      name,
      flags: view.getUint16(at + 8, true),
      method: view.getUint16(at + 10, true),
      compressedSize: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      localHeaderOffset: view.getUint32(at + 42, true),
    });
    at += 46 + nameLength + extraLength + commentLength;
  }

  async function read(name: string, maxBytes: number): Promise<Uint8Array | null> {
    const entry = entries.get(name);
    if (!entry) return null;
    if (entry.flags & FLAG_ENCRYPTED) throw new ZipError("the file is password-protected");
    const local = entry.localHeaderOffset;
    if (local + 30 > bytes.length || view.getUint32(local, true) !== LOCAL_HEADER) {
      throw new ZipError("corrupt entry header");
    }
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const stop = start + entry.compressedSize;
    if (stop > bytes.length) throw new ZipError("truncated entry");
    const raw = bytes.subarray(start, stop);

    if (entry.method === METHOD_STORE) {
      if (raw.length > maxBytes) throw new ZipError("an entry is too large");
      return raw;
    }
    if (entry.method !== METHOD_DEFLATE) throw new ZipError("unsupported compression");
    return inflate(raw, maxBytes);
  }

  return {
    names: [...entries.keys()],
    has: (name) => entries.has(name),
    read,
    async readText(name, maxBytes) {
      const data = await read(name, maxBytes);
      if (!data) return null;
      const text = decoder.decode(data);
      return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    },
  };
}

/** Inflate raw deflate data, refusing to produce more than `maxBytes`. */
async function inflate(data: Uint8Array, maxBytes: number): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel();
        throw new ZipError("an entry is too large once decompressed");
      }
      chunks.push(value);
    }
  } catch (err) {
    if (err instanceof ZipError) throw err;
    throw new ZipError("corrupt compressed data");
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}
