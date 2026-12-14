#!/usr/bin/env node
/**
 * Print a label link for a label design: a URL that opens the design in the
 * editor, ready to check and print (docs/agents.md).
 *
 *   node scripts/label-link.mjs examples/order-label.json
 *   node scripts/label-link.mjs - < label.json
 *   node scripts/label-link.mjs label.json --origin https://labels.example.com --plain
 *
 * --origin  the copy of the app to link to (default https://nobslabels.com)
 * --plain   no compression: longer, but readable by any base64 decoder
 *
 * Plain Node, no dependencies, so it runs anywhere Node 18+ does. The payload
 * format is the one src/storage/labelLink.ts reads: base64url of the JSON, or
 * "z." and base64url of the JSON compressed with raw DEFLATE. The JSON is
 * minified first; only a basic shape check happens here, and the editor
 * validates the design when the link is opened.
 */

import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";

/** The most decoded JSON a link may carry (MAX_LINK_JSON_BYTES in src/storage/labelLink.ts). */
const MAX_JSON_BYTES = 256 * 1024;

function fail(message) {
  process.stderr.write(`label-link: ${message}\n`);
  process.exit(1);
}

const args = process.argv.slice(2);
let origin = "https://nobslabels.com";
let plain = false;
let file = null;
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--plain") plain = true;
  else if (arg === "--origin") origin = args[++i] ?? fail("--origin needs a URL");
  else if (arg === "-h" || arg === "--help") {
    process.stdout.write(
      "usage: node scripts/label-link.mjs <label.json | -> [--origin URL] [--plain]\n",
    );
    process.exit(0);
  } else if (file === null) file = arg;
  else fail(`unexpected argument ${arg}`);
}
if (file === null)
  fail("usage: node scripts/label-link.mjs <label.json | -> [--origin URL] [--plain]");

let base;
try {
  base = new URL(origin);
} catch {
  fail(`--origin is not a URL: ${origin}`);
}
if (base.protocol !== "https:" && base.protocol !== "http:") fail("--origin must be http(s)");

let doc;
try {
  doc = JSON.parse(readFileSync(file === "-" ? 0 : file, "utf8"));
} catch (error) {
  fail(`could not read ${file === "-" ? "stdin" : file} as JSON: ${error.message}`);
}
if (typeof doc !== "object" || doc === null || !Array.isArray(doc.elements)) {
  fail('not a label design: expected an object with an "elements" list');
}

const json = Buffer.from(JSON.stringify(doc));
if (json.length > MAX_JSON_BYTES) {
  fail(
    `the design is ${json.length} bytes; a link carries at most ${MAX_JSON_BYTES}. Import it as a file instead.`,
  );
}
const payload = plain
  ? json.toString("base64url")
  : `z.${deflateRawSync(json, { level: 9 }).toString("base64url")}`;
process.stdout.write(`${base.origin}/app#label=${payload}\n`);
