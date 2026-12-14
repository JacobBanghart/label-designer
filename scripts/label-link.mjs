#!/usr/bin/env node
/**
 * Print a label link for a label design: a URL that opens the design in the
 * editor, ready to check and print (docs/agents.md).
 *
 *   node scripts/label-link.mjs examples/order-label.json
 *   node scripts/label-link.mjs - < label.json
 *   node scripts/label-link.mjs label.json --origin https://labels.example.com --plain
 *   node scripts/label-link.mjs examples/price-tag-2x1.json --data examples/price-tags.csv
 *
 * --origin  the copy of the app to link to (default https://nobslabels.com)
 * --plain   no compression: longer, but readable by any base64 decoder
 * --data    a CSV file of merge data to send with the label (`&data=...`)
 *
 * Plain Node, no dependencies, so it runs anywhere Node 18+ does. The payload
 * format is the one src/storage/labelLink.ts reads: base64url of the JSON, or
 * "z." and base64url of the JSON compressed with raw DEFLATE. The JSON is
 * minified first; only a basic shape check happens here, and the editor
 * validates the design (and reads the CSV like an imported file) when the
 * link is opened.
 */

import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";

/** The most decoded JSON a link may carry (MAX_LINK_JSON_BYTES in src/storage/labelLink.ts). */
const MAX_JSON_BYTES = 256 * 1024;

function fail(message) {
  process.stderr.write(`label-link: ${message}\n`);
  process.exit(1);
}

const USAGE =
  "usage: node scripts/label-link.mjs <label.json | -> [--data data.csv] [--origin URL] [--plain]\n";

const args = process.argv.slice(2);
let origin = "https://nobslabels.com";
let plain = false;
let file = null;
let dataFile = null;
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === "--plain") plain = true;
  else if (arg === "--origin") origin = args[++i] ?? fail("--origin needs a URL");
  else if (arg === "--data") dataFile = args[++i] ?? fail("--data needs a CSV file");
  else if (arg === "-h" || arg === "--help") {
    process.stdout.write(USAGE);
    process.exit(0);
  } else if (file === null) file = arg;
  else fail(`unexpected argument ${arg}`);
}
if (file === null) fail(USAGE.trim());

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

const encode = (bytes) =>
  plain
    ? bytes.toString("base64url")
    : `z.${deflateRawSync(bytes, { level: 9 }).toString("base64url")}`;

const json = Buffer.from(JSON.stringify(doc));
if (json.length > MAX_JSON_BYTES) {
  fail(
    `the design is ${json.length} bytes; a link carries at most ${MAX_JSON_BYTES}. Import it as a file instead.`,
  );
}
let link = `${base.origin}/app#label=${encode(json)}`;

if (dataFile !== null) {
  if (dataFile === "-" && file === "-") fail("the label and the data cannot both come from stdin");
  let csv;
  try {
    csv = readFileSync(dataFile === "-" ? 0 : dataFile);
  } catch (error) {
    fail(`could not read ${dataFile}: ${error.message}`);
  }
  if (csv.toString("utf8").trim() === "") fail(`${dataFile} is empty`);
  if (csv.length > MAX_JSON_BYTES) {
    fail(
      `the data is ${csv.length} bytes; a link carries at most ${MAX_JSON_BYTES}. Send the CSV as a file to import instead.`,
    );
  }
  // A binding that names no column shows its placeholder on every label.
  const header = csv
    .toString("utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/, 1)[0]
    .toLowerCase();
  for (const el of doc.elements) {
    const binding = el && typeof el.binding === "string" ? el.binding : "";
    if (binding !== "" && !header.includes(binding.trim().toLowerCase())) {
      process.stderr.write(`label-link: warning: no column "${binding}" in ${dataFile}\n`);
    }
  }
  link += `&data=${encode(csv)}`;
}
process.stdout.write(`${link}\n`);
